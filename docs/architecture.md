---
type: guide
title: EdgeMatte Architecture
status: draft
created: 2026-05-27
last_updated: 2026-12-01
---

# Architecture

EdgeMatte is a Cloudflare-native image matting pipeline deployed at
`https://edge-matte.ozby.dev`. The v1 shape is deliberately small and stable:
**one Worker, static assets, one R2 bucket, one pure pipeline core**.

The public product flow is: upload one image, remove the background, flip the
result horizontally, host a canonical result page plus raw image artifacts,
expose safe job status, and delete every artifact through a capability token.

## Architecture at a glance

```mermaid
flowchart LR
    DOMAIN[edge-matte.ozby.dev] --> WORKER[Cloudflare Worker]

    subgraph WORKER[Cloudflare Worker + Static Assets]
        ASSETS[Workers Static Assets<br/>SPA shell]
        ROUTES[Hono route adapter<br/>/api/jobs /r/:id /i/:id /i/:id/original /health /api/security-config]
        CORE[Pure processImageJob core]
        ROUTES --> CORE
        ROUTES --> ASSETS
    end

    CORE --> BGPORT[BackgroundRemovalProvider port]
    CORE --> IMGPORT[ImageTransformer port]
    CORE --> JOBPORT[JobRepository port]
    CORE --> STOREPORT[ImageObjectStore port]

    BGPORT --> CFSEG[CfImageSegmentProvider<br/>env.IMAGES segment=foreground + 2048px scale-down + PNG matte cleanup]
    IMGPORT --> CFIMG[CloudflareImagesTransformer<br/>env.IMAGES flip=h]
    JOBPORT --> R2[(R2 jobs/*.json)]
    STOREPORT --> R2BLOBS[(R2 image objects)]
```

The v1 implementation runs inline within the Worker request. Queue mode remains
an optional adapter boundary if out-of-band execution is later required.

## Runtime request path

```mermaid
flowchart TD
    START[User selects one image] --> CLIENT_VALIDATE[Client-side size/type preview]
    CLIENT_VALIDATE --> POST[POST /api/jobs multipart/form-data]
    POST --> LIMIT[Hono bodyLimit 8 MiB]
    LIMIT --> MAGIC[Exact MIME + magic-byte validation]
    MAGIC --> JOB_CREATE[Create ImageJob + persist status=uploading]
    JOB_CREATE --> STORE_ORIGINAL[(R2 original object)]
    STORE_ORIGINAL --> BG_CALL[Provider remove background<br/>2048px scale-down + bounded matte cleanup + 10s deadline]
    BG_CALL --> FLIP[Cloudflare Images binding<br/>env.IMAGES flip=h]
    FLIP --> STORE_PROCESSED[(R2 processed object)]
    STORE_PROCESSED --> READY[Update job status=ready]
    READY --> RESPONSE[201 id/status/resultUrl/imageUrl/originalImageUrl/deleteToken/pollUrl]

    LIMIT -->|too large| ERR_413[413 file_too_large]
    MAGIC -->|unsupported/spoofed| ERR_415[415 unsupported_media_type]
    BG_CALL -->|timeout/provider error| FAIL_PROVIDER[failed background_provider_failed]
    FLIP -->|transform error| FAIL_TRANSFORM[failed image_transform_failed]
    FAIL_PROVIDER --> CLEANUP[Update status=failed + best-effort blob cleanup]
    FAIL_TRANSFORM --> CLEANUP
```

## Ports and adapters

```mermaid
classDiagram
    class ProcessImageJob {
      +run(command, deps) ImageJob
    }
    class BackgroundRemovalProvider {
      <<interface>>
      +removeBackground(input, signal) Blob
    }
    class ImageTransformer {
      <<interface>>
      +flipHorizontalAsPng(input) Blob
    }
    class JobRepository {
      <<interface>>
      +create(job)
      +update(job)
      +get(id) ImageJob
      +delete(id)
    }
    class ImageObjectStore {
      <<interface>>
      +putOriginal(job, file)
      +putProcessed(job, body, contentType)
      +getOriginal(id) Response
      +getProcessed(id) Response
      +deleteAll(job)
    }

    ProcessImageJob --> BackgroundRemovalProvider
    ProcessImageJob --> ImageTransformer
    ProcessImageJob --> JobRepository
    ProcessImageJob --> ImageObjectStore

    BackgroundRemovalProvider <|.. CfImageSegmentProvider
    BackgroundRemovalProvider <|.. MockBackgroundRemovalProvider
    ImageTransformer <|.. CloudflareImagesTransformer
    ImageTransformer <|.. MockTransformer
    JobRepository <|.. R2JobRepository
    ImageObjectStore <|.. R2ImageObjectStore
```

HTTP, provider APIs, image transforms, and R2 stay outside the pure pipeline
core.

Both production image adapters stream through the Cloudflare Images **Workers
binding** (`env.IMAGES`):

```ts
const segmented = await env.IMAGES.input(uploadStream)
  .transform({ segment: "foreground", width: 2048, height: 2048, fit: "scale-down" })
  .output({ format: "image/png" });
const cleaned = await cleanPngMatteEdges(await (await segmented.response()).blob());

const flipped = await env.IMAGES.input(cleaned.stream())
  .transform({ flip: "h" })
  .output({ format: "image/png" });
```

### Isolate memory envelope

Cloudflare Workers isolates enforce a 128 MB memory ceiling. `CfImageSegmentProvider`
caps segmentation output at `2048x2048` (`fit: "scale-down"`), and
`cleanPngMatteEdges` inspects the 33-byte PNG `IHDR` slice before buffering or
inflating `IDAT`:

- Only non-interlaced 8-bit RGB/RGBA PNGs within `4,194,304` pixels (`2048x2048`,
  `16 MiB` RGBA) enter pixel-level edge cleanup; other valid PNG encodings pass
  through untouched.
- `DecompressionStream("deflate")` output is capped at `height * (1 + width * channels)`
  bytes and unfiltered with a two-row scratch buffer, keeping single-request peak
  buffers near `~32 MiB` within the shared 128 MB isolate budget.

## Upload sequence

```mermaid
sequenceDiagram
    participant U as User
    participant UI as Browser / SPA
    participant API as Hono Worker
    participant Core as processImageJob
    participant R2 as R2 bucket
    participant BG as CfImageSegmentProvider
    participant IMG as CloudflareImagesTransformer

    U->>UI: Select image
    UI->>UI: Preview + client validation
    UI->>API: POST /api/jobs
    API->>API: bodyLimit + Turnstile guard + parse multipart
    API->>Core: command + Cloudflare adapters
    Core->>Core: validate size + exact MIME/magic bytes
    Core->>R2: Create jobs/{id}.json (status=uploading)
    Core->>R2: Put images/{id}/original
    Core->>BG: Remove background (10s deadline)
    BG-->>Core: Cleaned PNG cutout
    Core->>IMG: Transform cutout via env.IMAGES flip=h
    IMG-->>Core: Flipped PNG blob
    Core->>R2: Put images/{id}/processed
    Core->>R2: Update jobs/{id}.json (status=ready)
    Core-->>API: Public job + delete token
    API-->>UI: 201 resultUrl + imageUrl + originalImageUrl + deleteToken + pollUrl
    UI->>UI: history.replaceState('/r/:id')
    UI->>API: GET /i/:id + GET /i/:id/original
    API->>R2: Read processed + original objects
    API-->>UI: Processed + original images for compare slider
```

## Job state machine

```mermaid
stateDiagram-v2
    [*] --> validating
    validating --> failed: invalid upload (in-memory only)
    validating --> uploading: accepted image (persisted)
    uploading --> failed: storage / provider / transform error
    uploading --> ready: original + processed stored
    ready --> deleted: valid delete token
    failed --> deleted: R2 lifecycle expiration
    deleted --> [*]
```

Upload rejections (size, MIME, magic-byte) throw in `assertSupportedFile`
**before** any R2 write. Accepted inline jobs perform two metadata writes on
success: `create(uploading)` before storing the original blob and `update(ready)`
after storing the processed PNG. Pre-commit failures record `status="failed"`
and delete blobs best-effort; if the terminal `ready` metadata write itself
throws, stored blobs are preserved so a potentially committed `ready` record
never loses its objects.

Only safe status values and coarse error codes are exposed publicly. Internal
error details, object keys, and token hashes stay private.

## Storage layout

```mermaid
flowchart TD
    ID[job id job_...] --> META[jobs/{id}.json<br/>ImageJob metadata]
    ID --> ORIGINAL[images/{id}/original<br/>source upload]
    ID --> PROCESSED[images/{id}/processed<br/>background removed + flipped]

    META --> SAFE[PublicImageJob<br/>id status resultUrl imageUrl originalImageUrl pollUrl timestamps errorCode]
    META --> SECRET[Private fields<br/>deleteTokenHash object keys]
    ORIGINAL --> CLEANUP[deleteAll + R2 lifecycle rules]
    PROCESSED --> CLEANUP
    META --> CLEANUP
```

R2 is the sole persistence layer in v1. Pulumi configures `expire-stale-job-metadata`
(`jobs/`) and `expire-stale-image-objects` (`images/`) lifecycle rules as a
safety net for uncollected or failed artifacts.

## System invariants

| Requirement                                | Implementation contract                                                                                                                                   |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Upload a single image                      | `POST /api/jobs` accepts one multipart file up to 8 MiB with exact MIME + magic-byte verification (`PNG`, `JPEG`, `RIFF....WEBP`).                        |
| Remove background at the edge              | `BackgroundRemovalProvider` port with `CfImageSegmentProvider` (`env.IMAGES` `segment: "foreground"`, `2048px` `scale-down`, bounded PNG matte cleanup).  |
| Flip horizontally after background removal | `ImageTransformer` port with `CloudflareImagesTransformer` (`env.IMAGES` `flip: "h"`).                                                                    |
| Host processed image online at unique URL  | Worker serves canonical `GET /r/:id` result pages plus no-store raw `GET /i/:id` and `GET /i/:id/original` image routes on `https://edge-matte.ozby.dev`. |
| Delete uploaded and processed images       | `DELETE /api/jobs/:id` verifies `deleteToken` against `deleteTokenHash` in constant time and deletes original, processed, and metadata objects.           |
| TypeScript full-stack deployment           | Worker, pure core, adapters, SPA client, and Pulumi infrastructure are strict TypeScript deployed to `edge-matte.ozby.dev`.                               |

## Delete flow

```mermaid
sequenceDiagram
    participant UI as Browser / SPA
    participant API as Hono Worker
    participant Core as verifyDeleteToken
    participant R2 as R2 bucket

    UI->>API: DELETE /api/jobs/:id { deleteToken }
    API->>R2: Read jobs/{id}.json
    API->>Core: Constant-time SHA-256 digest compare
    alt token valid
        API->>R2: Delete original + processed objects
        API->>R2: Delete job metadata
        API-->>UI: 204 No Content
    else token invalid
        API-->>UI: 401 invalid_delete_token
    else job missing
        API-->>UI: 404 image_not_found
    end
```

The delete token is a capability. Losing it is unrecoverable by design because
v1 has no user accounts.

## Quality and E2E reuse

```mermaid
flowchart TD
    DEV[Developer / CI] --> VP[vite-plus scripts<br/>vp check / vp fmt / vp run test]
    DEV --> WP[Webpresso app CLI<br/>wp setup / wp audit]
    DEV --> MCP[Webpresso MCP tools<br/>wp_audit / structured verification lanes]

    VP --> UNIT[Unit + route tests]
    UNIT --> WORKERS[Cloudflare Workers pool + Node forks tests]
    UNIT --> CLIENT[Framework-free DOM tests / happy-dom]

    WP --> E2E[Webpresso E2E host adapter]
    E2E --> MANIFEST[apps/e2e suite manifest]
    MANIFEST --> CONTRACT[upload-delete-contract: HTTP upload→serve→delete + error envelopes]
    MANIFEST --> SMOKE[smoke: /health + SPA shell]
    MANIFEST --> UPLOAD[upload-delete: Playwright browser journey]
    MANIFEST --> PROD[production-smoke: edge-matte.ozby.dev health + shell]
    MANIFEST --> PRODJOURNEY[production-journey: real upload→transform→delete on prod]

    CONTRACT --> PRGATE[CI e2e job — gates every PR, hermetic mock mode]
    SMOKE --> PRGATE
    UPLOAD --> PRGATE
    PROD --> POSTDEPLOY[release.yml — production smoke and journey checks]
    PRODJOURNEY --> POSTDEPLOY

    WP --> DOCS[docs + blueprint lifecycle audits]
```

The three hermetic suites (`upload-delete-contract`, `smoke`, `upload-delete`)
gate every PR via the CI `e2e` job using `wrangler dev` + `E2E_MOCK_PIPELINE:1`
— no secrets, deterministic. `production-journey` runs post-deploy against live
prod and is the only suite that asserts the live Workers Images transform (output
bytes differ from input); the mock pipeline is a pass-through and cannot.

Quality gates are adopted from the Webpresso/IngestLens pattern rather than
reinvented locally. EdgeMatte keeps project-specific journey files and suite
registration in `apps/e2e`; execution planning, structured QA lanes, formatting,
test presets, and blueprint audits come from the Webpresso app and vite-plus.

## Infrastructure deployment ownership

Release/bootstrap companions:
[`docs/release.md`](./release.md) and [`infra/README.md`](../infra/README.md).

```mermaid
flowchart LR
    GH[GitHub repo] --> CI[GitHub Actions]
    CI --> CHECKS[Webpresso/vite-plus gates<br/>format check, lint, typecheck, tests, e2e smoke, build]
    CHECKS --> DRY[wrangler deploy --dry-run]
    CHECKS --> PREVIEW[deploy-preview.yml<br/>main -> preview_main<br/>PR -> preview_pr_n + destroy]
    PREVIEW --> PREVIEWDOMAINS[custom-domain preview Workers<br/>preview-main.edge-matte.ozby.dev<br/>preview-pr-&lt;n&gt;.edge-matte.ozby.dev]
    DRY --> RELEASE[release metadata gate<br/>version_pr releaseVersion]
    RELEASE --> DEPLOY[secret-provider-injected credentials<br/>wrangler deploy --env production]
    DEPLOY --> URL[edge-matte.ozby.dev]
    URL --> SMOKE[post-deploy smoke<br/>GET /health + GET /]

    PULUMI[Pulumi] --> R2[(R2 bucket)]
    PULUMI --> LIFE[R2 lifecycle rules]

    WRANGLER[Wrangler config] --> WORKER[Cloudflare Worker]
    WRANGLER --> ASSETS[Workers Static Assets]
    WRANGLER --> BINDINGS[Worker bindings + secret names]
    WRANGLER --> ROUTES[custom_domain=true route]

    WORKER --> R2
    WORKER --> IMAGES[Cloudflare Images binding]
```

Boundary rule: Pulumi owns durable infrastructure. Wrangler owns Worker-scoped
deployment, static assets, routes, bindings, and secret names. Preview Workers
are separate Worker names (`edge-matte-preview-main` and
`edge-matte-preview-pr-<n>`) with `workers_dev = false` and custom-domain routes
managed by the preview deploy script: `preview-main.edge-matte.ozby.dev` for
main and `preview-pr-<n>.edge-matte.ozby.dev` for pull requests. Production
remains the stable `edge-matte` Worker and `edge-matte.ozby.dev` route. Secret
values live in the configured secret provider and Cloudflare, not GitHub files.

## Optional queue execution

```mermaid
flowchart TD
    POST[POST /api/jobs] --> CREATE[Create job status=queued]
    CREATE --> PUT[(R2 original + metadata)]
    PUT --> ENQUEUE[(Cloudflare Queue)]
    ENQUEUE --> RESPONSE[202 id/pollUrl/deleteToken]

    ENQUEUE --> CONSUMER[Queue consumer adapter]
    CONSUMER --> CORE[processImageJob core]
    CORE --> READY[status=ready]
    CORE --> FAILED[status=failed]

    POLL[GET /api/jobs/:id] --> STATUS[(R2 job metadata)]
    STATUS --> UI[Status timeline]
```

Queue mode reuses the same ports and `processImageJob` core if provider latency
or batch workloads ever require asynchronous execution.

## Governance

`docs/architecture.md` is the human-readable architecture source of truth.
`docs/architecture.contract.json` is the machine-checkable contract that active
blueprints must link and satisfy.

Architecture-changing blueprints must:

- link `docs/architecture.md`
- link `docs/architecture.contract.json`
- include `## Architecture before`
- include `## Architecture after`

Shared enforcement for EdgeMatte, IngestLens, and sibling repos:

```bash
wp audit architecture-drift --root .
```
