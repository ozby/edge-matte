---
type: blueprint
title: "Harden EdgeMatte image validation, isolate memory bounds, CI runner support, and architecture docs"
status: completed
complexity: M
owner: "antigravity"
created: "2026-12-01"
last_updated: "2026-12-01"
tags:
  - "architecture"
  - "security"
  - "workers"
  - "docs"
review_dispositions:
  - finding_id: "gate:84eb35e32d233ca5:claude:claude-sonnet-5-5#1"
    disposition: fixed
    evidence: "Task 1.2 and C2 now explicitly specify the full env.IMAGES chain .transform({ segment: \"foreground\", width: 2048, height: 2048, fit: \"scale-down\" }).output({ format: \"image/png\" }), ensuring JPEG and WebP uploads always reach cleanPngMatteEdges as PNG, and cf-image-segment-provider.test.ts verifies JPEG/WebP source blobs produce PNG output passed to matte cleanup."
  - finding_id: "gate:84eb35e32d233ca5:claude:claude-sonnet-5-5#2"
    disposition: fixed
    evidence: "Added C10 (repo:apps/workers/src/adapters/cloudflare/images-transformer.ts) and updated Task 2.1 to attribute .transform({ segment: \"foreground\", width: 2048, height: 2048, fit: \"scale-down\" }).output({ format: \"image/png\" }) to CfImageSegmentProvider and .transform({ flip: \"h\" }).output({ format: \"image/png\" }) to CloudflareImagesTransformer.flipHorizontalAsPng."
  - finding_id: "gate:84eb35e32d233ca5:claude:claude-sonnet-5-5#3"
    disposition: fixed
    evidence: "Task 1.2 now specifies raceWithDeadlineSignal(promise, signal) in CfImageSegmentProvider (attaching a one-shot abort listener with cleanup in finally alongside removeBackgroundWithDeadline in process-image-job.ts) so in-flight IMAGES transform, blob read, and matte cleanup reject immediately on signal abort with 502 background_provider_failed, proven by a mid-flight stalled-transform abort test."
  - finding_id: "gate:84eb35e32d233ca5:claude:claude-sonnet-5-5#4"
    disposition: not-a-blocker
    evidence: "Per blueprint_put Promotion Gates contract (C8), the promotion harness runs in a materialized target without prebuilt apps/client/dist and permits only single-file wp format --check --files or wp test --files commands (forbidding wp e2e and workerd pool suites that require build artifacts); worker Vitest/Stryker suites and Playwright upload-delete E2E are enforced in Task 1.1-1.3 verification and CI."
  - finding_id: "gate:84eb35e32d233ca5:claude:claude-sonnet-5-5#5"
    disposition: fixed
    evidence: "Clarified in C1, Task 1.1, and Task 2.1 that MAX_UPLOAD_BYTES (8 MiB) pre-exists in process-image-job.ts and maps >8 MiB inputs to fileTooLargeError() (413 file_too_large), tested at exact 8 MiB (accepted) and 8 MiB + 1 byte (413), and documented in README.md and docs/architecture.md."
  - finding_id: "gate:84eb35e32d233ca5:claude:claude-sonnet-5-5#6"
    disposition: fixed
    evidence: "Task 1.2 acceptance now explicitly includes exact equality-boundary tests: a 2048x2048 (4,194,304-pixel) PNG and an IDAT stream inflating to exact height*(1+width*channels) bytes are decoded and cleaned, whereas 4,194,305 pixels bypasses untouched and +1 inflated byte throws."
  - finding_id: "gate:84eb35e32d233ca5:claude:claude-sonnet-5-5#7"
    disposition: fixed
    evidence: "Task 1.1 acceptance now explicitly asserts that if repository.update(ready) throws after putProcessed, processImageJob rejects with 500 storage_failed (no 201 or deleteToken issued), stored metadata remains uploading, and both original and processed R2 blobs survive (deleteAll not called) until R2 prefix lifecycle expiry."
  - finding_id: "gate:84eb35e32d233ca5:claude:claude-sonnet-5-5#8"
    disposition: fixed
    evidence: "Task 1.1 and Architecture after explicitly preserve the full ImageJobStatus union (queued, uploading, removing_background, flipping, ready, failed) in apps/workers/src/core/image-job.ts so pre-deploy R2 records remain readable while asserting inline POST /api/jobs writes only uploading then ready/failed."
  - finding_id: "gate:84eb35e32d233ca5:claude:claude-sonnet-5-5#9"
    disposition: fixed
    evidence: "Updated C9 and Task 1.3 with concrete verification: playwright-core@1.65.2 package/lib/coreBundle.js defines hostPlatform ubuntu26.04-x64, deps[\"ubuntu26.04-x64\"], and Chrome-for-Testing URLs, and Task 1.3 verifies playwright install chromium + upload-delete browser journey locally and in GitHub Actions ubuntu-latest CI."
  - finding_id: "gate:84eb35e32d233ca5:claude:claude-sonnet-5-5#10"
    disposition: fixed
    evidence: "Corrected D3, Architecture after, and Edge Cases wording: Pulumi R2 lifecycle rules in infra/src/resources/lifecycle.ts expire jobs/ and images/ prefixes independently by age, while writing uploading metadata before putOriginal provides pre-upload job bookkeeping and failed-status recording."
  - finding_id: "gate:84eb35e32d233ca5:claude:claude-sonnet-5-5#11"
    disposition: fixed
    evidence: "Updated Task 1.1 acceptance to test verifyDeleteToken against valid, wrong, empty, and malformed-length stored expectedHash digests, while routes.test.ts preserves the public API contract (404 job_not_found vs 403 invalid_delete_token)."
  - finding_id: "gate:84eb35e32d233ca5:claude:claude-sonnet-5-5#12"
    disposition: fixed
    evidence: "Updated Decision Summary, D2, and Task 1.2 to state the complete worst-case 2048x2048 RGBA buffer budget (<=8 MiB PNG + 16 MiB inflated scanlines + 16 MiB RGBA + 16 MiB re-encode scanlines = ~56 MiB transient peak, <50% of the 128 MB Worker isolate limit) and assert decoded output dimensions in cleaner/provider tests."
progress: 100% (4/4 tasks done, 0 blocked, updated 2026-12-01)
worktree_owner_id: owner-50562cd1aa8e
worktree_owner_branch: bp/harden-pipeline-and-docs
completed_at: "2026-12-01"
---

<!-- wp-blueprint-source-v1 {"blueprint_id":"6008c2eb-5b4f-44e2-b5c1-ac05dc1fede3","head_id":"94ea1db9-ef30-4a7d-9ae0-e58c0038a979","content_version_id":"2d1d72e2-5c08-4958-b103-8ede7feea6be","relationship_revision_id":"531c2546-a7bf-4a1f-8fcd-c92e36e4e7f1"} -->

# Harden EdgeMatte image validation, isolate memory bounds, CI runner support, and architecture docs

## Product wedge anchor

- **Stage outcome:** EdgeMatte operates end-to-end as a Cloudflare-native edge pipeline and Webpresso + vite-plus consumer with bounded isolate memory usage, green Ubuntu 26.04 CI, and accurate architecture documentation.
- **Consuming surface:** Cloudflare Worker upload/delete pipeline (POST /api/jobs, DELETE /api/jobs/:id), client SPA shell (apps/client), workspace test/E2E harnesses, and architecture/operator docs on edge-matte.ozby.dev.
- **New user-visible capability:** Uploads enforce exact MIME-to-magic-byte matching (PNG, JPEG, WebP RIFF+WEBP), downscale >2048px inputs via env.IMAGES to PNG before bounded PNG matte cleanup, commit inline job metadata in two crash-safe R2 writes with constant-time capability-token deletion, run Playwright E2E cleanly on Ubuntu 26.04 CI runners without formatter digest drift, and ship accurate documentation aligned with the live codebase.

## Summary

**Goal:** Harden EdgeMatte's file-header validation, Cloudflare Workers PNG matte memory bounds, crash-safe inline metadata writes, workspace test/formatter/Playwright configs, and architecture documentation on `edge-matte.ozby.dev` while preserving the Webpresso and vite-plus thin-consumer contract.

- [Architecture narrative](../../../docs/architecture.md)
- [Architecture contract](../../../docs/architecture.contract.json)
- Production deployment target: `edge-matte.ozby.dev`

## Lane alignment

- **Base revision:** `origin/main` at `d8c1199a13cabab8a798ece28f7841a21d015ef3`.
- **Owned by others (explicit non-goals):** Open PR `#67` (`fix/cfprod-pin-drop-issues-permission`) owns `.github/workflows/deploy-production.yml` and `.github/workflows/release.yml`; existing draft blueprints under `blueprints/draft/migrate-agent-kit-ci-bootstrap-to-immutable-setup-wp/` and `blueprints/draft/repoint-setup-wp-to-the-public-github-actions-action/` remain untouched. No `.github/workflows/**` or `.github/CODEOWNERS` files are modified.

## Decision Summary

- **Principles:**
  1. **Zero-import hexagonal core:** Keep `apps/workers/src/core/` pure Web-standard TypeScript so unit tests run identically in `workerd` (`@cloudflare/vitest-pool-workers`) and Node.js (`vitest.stryker.config.ts` `pool: "forks"`).
  2. **Bounded edge image envelope:** Downscale `>2048px` inputs via `env.IMAGES` (`.transform({ segment: "foreground", width: 2048, height: 2048, fit: "scale-down" }).output({ format: "image/png" })`), validate the full 33-byte PNG `IHDR` subset (`8-bit RGB/RGBA`, non-interlaced, `<= 4,194,304` pixels) via `Blob.slice(0, 33)`, and cap `IDAT` inflation at `height * (1 + width * channels)` bytes (`~56 MiB` worst-case transient peak across PNG/inflated/RGBA/re-encode buffers, `<50%` of the `128 MB` Workers isolate limit).
  3. **Crash-safe two-write inline metadata:** Write `jobs/{id}.json` once before blob uploads (`status: "uploading"`) for pre-upload job bookkeeping and `failed`-status recording, and once at terminal completion (`status: "ready"` or `"failed"`), cutting 3 unobservable intermediate R2 `PUT`s while preserving committed blobs if the terminal `ready` metadata write throws (with Pulumi prefix lifecycle rules independently expiring `jobs/` and `images/` objects by age).
  4. **Contract-tested docs and tooling:** Exclude `blueprints/` in `.prettierignore` so `vp fmt` never mutates sealed review artifacts, upgrade `@playwright/test` to `^1.65.2` for Ubuntu 26.04 CI runners without editing CODEOWNERS-protected workflows, and enforce absence of retired doc claims via automated tests.
- **Drivers:** (1) Guarantee matte cleanup runs on `>4 MP` JPEG/WebP/PNG photos while bounding Worker isolate memory and abort deadlines; (2) close MIME/magic-byte spoofing, metadata/blob race edges, and digest timing leaks in `core/`; (3) eliminate formatter digest drift, `ubuntu26.04-x64` Playwright install failures, `wp test --file` flag retirement errors, and doc drift (`postinstall`, `segment-tmp`, `task.pdf`, unfilled escalation-map placeholders).
- **Options considered:**
  - _Option A (Chosen):_ `IMAGES` `2048x2048` `scale-down` + `.output({ format: "image/png" })` + abort-listener race + full `IHDR` subset & inflated-byte cap + crash-safe two-write inline persistence + `.prettierignore` `blueprints/` exclusion + `@playwright/test` `^1.65.2` + drift-tested concise docs, keeping the Webpresso/vite-plus thin-consumer contract intact.
  - _Option B (Rejected — pin `runs-on: ubuntu-24.04` in `.github/workflows/ci.yml` or replace `wp`/`vp` scripts with raw `pnpm`):_ Modifying `.github/workflows/**` triggers `.github/CODEOWNERS` external review blocks and overlaps workflow lanes; raw `pnpm` scripts violate `test/thin-consumer-contract.test.ts` and `.webpressorc.json`.
  - _Option C (Rejected — blob-first single metadata write):_ Loses pre-upload job bookkeeping / `failed`-status visibility on early failures and risks deleting blobs under a committed `ready` record if an ambiguous terminal write throws.

## Architecture before

- `processImageJob` in `apps/workers/src/core/process-image-job.ts` enforces `MAX_UPLOAD_BYTES` (`8 MiB` -> `413 file_too_large`), checks `RIFF` (`0..3`) without `WEBP` (`8..11`), validates magic headers independently of `file.type`, and performs 5 sequential `jobs/{id}.json` R2 writes (`create` + 4 `update` calls) during synchronous inline `POST /api/jobs` requests.
- `verifyDeleteToken` in `apps/workers/src/core/image-job.ts` compares SHA-256 hex digests with `===`.
- `CfImageSegmentProvider` calls `.transform({ segment: "foreground" }).output({ format: "image/png" })` without bounding output dimensions or racing in-flight stages against `signal`, and `cleanPngMatteEdges` in `apps/workers/src/adapters/cloudflare/png-matte-edge-cleaner.ts` buffers the entire PNG and inflates `IDAT` without an `IHDR` preflight or inflated-byte cap.
- `.prettierignore` excludes only `AGENTS.md` (causing `vp fmt` to reformat `blueprints/**/review-artifacts/*.md` and invalidate `review-events.jsonl` SHA-256 digests); `@playwright/test` `1.60.0` fails `playwright install --with-deps chromium` on GitHub Actions `ubuntu-latest` (`ubuntu26.04-x64`); `apps/{client,e2e}/package.json` and `infra/package.json` pass the retired `--file vitest.config.ts` flag to `wp test`; and `docs/architecture.md` / `README.md` still describe `/internal/raw/segment-tmp/*`, `postinstall`, an 8-phase UI state machine, `React/jsdom` tests, and `task.pdf` / interview notes.

## Architecture after

- `assertSupportedFile` in `apps/workers/src/core/process-image-job.ts` preserves `MAX_UPLOAD_BYTES` (`8 MiB` -> `413 file_too_large`), enforces exact MIME string membership (`"image/png"`, `"image/jpeg"`, `"image/webp"`), and checks matching magic bytes via `file.slice(0, 12)` (8-byte PNG signature, 3-byte JPEG `FF D8 FF`, 12-byte `RIFF....WEBP`), rejecting empty, parameterized, unknown, or mismatched inputs with `415 unsupported_media_type`.
- `verifyDeleteToken` in `apps/workers/src/core/image-job.ts` uses a constant-time byte-comparison accumulator over SHA-256 hex digests (portable across `workerd` and Node.js `forks`), while `ImageJobStatus` retains all existing union variants (`queued`, `uploading`, `removing_background`, `flipping`, `ready`, `failed`) so pre-deploy R2 records remain readable.
- `processImageJob` executes two R2 metadata writes on the happy path: `repository.create(uploading)` before `putOriginal` (recording pre-upload job state), followed by `putOriginal` -> `removeBackgroundWithDeadline` -> `flipHorizontalAsPng` (`CloudflareImagesTransformer` `.transform({ flip: "h" }).output({ format: "image/png" })`) -> `putProcessed`, and one terminal `repository.update(ready)`. Pre-commit errors update metadata to `failed` and run best-effort `deleteAll(job)`; if the terminal `ready` `repository.update` throws, `processImageJob` rejects with `500 storage_failed` while preserving `uploading` metadata and both blobs (relying on Pulumi's independent prefix lifecycle rules on `jobs/` and `images/` for eventual TTL cleanup).
- `CfImageSegmentProvider` races in-flight `env.IMAGES` `.transform({ segment: "foreground", width: 2048, height: 2048, fit: "scale-down" }).output({ format: "image/png" })`, `response.blob()`, and `cleanPngMatteEdges` against an abort-event listener on `signal` (`502 background_provider_failed` on deadline abort). `cleanPngMatteEdges` parses all `IHDR` fields from `input.slice(0, 33)`, rejects zero/truncated headers (`502 background_provider_failed`), returns `input` untouched when outside `{ bitDepth: 8, colorType: 2 | 6, compression: 0, filter: 0, interlace: 0, width * height <= 4_194_304 }`, caps `DecompressionStream("deflate")` output at `height * (1 + width * channels)` bytes, and unfilters rows using a 2-row scratch buffer (`~56 MiB` worst-case transient peak at `2048x2048` RGBA).
- `.prettierignore` excludes `AGENTS.md` and `blueprints/` (verified in `test/workspace-scaffold.test.ts`); `package.json`, `apps/e2e/package.json`, and `pnpm-lock.yaml` upgrade `@playwright/test` to `^1.65.2` (verified `ubuntu26.04-x64` Chromium + native deps); `apps/client/src/ui.ts` uses HTTPS for all external links; workspace `test` scripts use `wp test`; and `docs/architecture.contract.json` stays verified alongside reconciled `docs/architecture.md`, `README.md`, `CONTRIBUTING.md`, `VISION.md`, `AGENTS.md`, and `docs/research/*.md`, locked by `test/check-architecture-drift.test.ts`.

## Non-goals

- Modifying `.github/workflows/**` or `.github/CODEOWNERS` (owned by open PR `#67` and protected by CODEOWNERS).
- Changing public HTTP route paths, response JSON field names, `/health` payload `{ status: "ok", version: "0.1.0" }`, `DELETE /api/jobs/:id` status semantics (`404` vs `403`), or R2 object key layout (`jobs/{id}.json`, `images/{id}/original`, `images/{id}/processed`).
- Adding queued execution selectors or changing the Webpresso + vite-plus thin-consumer script contract enforced by `test/thin-consumer-contract.test.ts`.

## Edge Cases and Risks

- **Non-8-bit, exact-cap, or oversized PNG cutouts:** `2048x2048` (`4,194,304`-pixel) 8-bit RGB/RGBA PNGs with `IDAT` inflating to `height * (1 + width * channels)` bytes are decoded and cleaned; valid 16-bit, palette, interlaced, or `>= 4,194,305`-pixel PNGs bypass `cleanPngMatteEdges` untouched after the 33-byte `IHDR` check; truncated headers, zero dimensions, missing `IEND`, or `IDAT` streams inflating past `height * (1 + width * channels)` throw and map to `502 background_provider_failed`.
- **Crash or timeout around metadata writes:** Pulumi's R2 prefix lifecycle rules (`infra/src/resources/lifecycle.ts`) expire `jobs/` and `images/` objects by age independently of metadata content; writing `uploading` metadata before `putOriginal` ensures pre-upload bookkeeping and `failed` status updates, while skipping `deleteAll` when the final `ready` metadata write throws returns `500 storage_failed` without deleting blobs under a potentially succeeded commit.
- **Preserving existing root contract assertions:** All phrases pinned by `test/release-docs-parity.test.ts` and `test/workspace-scaffold.test.ts` remain intact in `docs/release.md` and workspace configs; `test/check-architecture-drift.test.ts` and `test/workspace-scaffold.test.ts` add concrete positive and negative assertions.

## Wave 1: 1

<!-- wp-blueprint-wave-v1 {"id":"19d24817-678b-4dfd-b850-6b1aa3bfb614","ref":"1","title":"1"} -->

#### Task 1.1: Harden file-header validation, constant-time token check, and two-write metadata persistence
<!-- wp-blueprint-task-v1 {"id":"d21648ee-5ee0-44ba-a9d3-c88c469a53f7","ref":"1.1"} -->

**Status:** done
**Verification:**

```webpresso-evidence-v1
[{"command":"vp exec --filter @edge-matte/worker -- vitest run --config vitest.config.ts && vp exec --filter @edge-matte/worker -- vitest run --config vitest.stryker.config.ts && wp lint --files apps/workers/src/core/image-job.ts apps/workers/src/core/process-image-job.ts apps/workers/test/process-image-job.test.ts apps/workers/test/routes.test.ts","exit_code":0,"kind":"integration","result":"pass","target_files":["apps/workers/src/core/image-job.ts","apps/workers/src/core/process-image-job.ts","apps/workers/test/process-image-job.test.ts","apps/workers/test/routes.test.ts"],"ts":"2026-12-01T20:50:00.000Z"}]
```
**Wave:** 1
**Lane:** worker-core
**Depends:** None

Harden `apps/workers/src/core/process-image-job.ts` and `apps/workers/src/core/image-job.ts` with exact MIME-to-magic-byte verification via `file.slice(0, 12)`, portable constant-time SHA-256 digest comparison, and crash-safe two-write inline metadata persistence while preserving `MAX_UPLOAD_BYTES` (`413 file_too_large`) and the `ImageJobStatus` union. Add unit and route tests in `apps/workers/test/process-image-job.test.ts` and `apps/workers/test/routes.test.ts` covering 8 MiB boundary, MIME/header edge cases, malformed stored hash digests, two-write ordering, pre-commit failure cleanup, and terminal `ready` update failure outcomes.

**Acceptance:**
- [x] `assertSupportedFile` enforces `MAX_UPLOAD_BYTES` (`8 MiB`, accepting exact `8 MiB` and rejecting `8 MiB + 1` byte with `413 file_too_large`) and exact `file.type` equality (`"image/png"`, `"image/jpeg"`, `"image/webp"`) paired with matching `file.slice(0, 12)` magic bytes (8-byte PNG signature, 3-byte JPEG `FF D8 FF`, 12-byte `RIFF....WEBP`), rejecting empty, parameterized, unknown, mismatched, RIFF-WAVE, and truncated headers with `415 unsupported_media_type`.
- [x] `verifyDeleteToken` performs constant-time byte comparison over SHA-256 hex digests and passes both `@cloudflare/vitest-pool-workers` and Node `vitest.stryker.config.ts` suites across valid, wrong, empty, and malformed-length stored `expectedHash` digests while `ImageJobStatus` keeps all existing union members (`queued`, `uploading`, `removing_background`, `flipping`, `ready`, `failed`).
- [x] `processImageJob` performs two metadata writes on success (`repository.create` with `uploading` before `putOriginal`, then `repository.update` with `ready` after `putProcessed`, zero intermediate updates), updates metadata to `failed` and deletes blobs on pre-commit stage errors, and if the terminal `ready` `repository.update` throws after `putProcessed`, rejects with `500 storage_failed` (issuing no `201` or `deleteToken`), leaves stored metadata at `uploading`, and preserves both `original` and `processed` blobs (`deleteAll` not called).

#### Task 1.2: Downscale segment inputs to 2048px PNG, race deadline aborts, and bound PNG matte memory
<!-- wp-blueprint-task-v1 {"id":"1977a3b8-9130-46c2-8923-de95b9d65de7","ref":"1.2"} -->

**Status:** done
**Verification:**

```webpresso-evidence-v1
[{"command":"vp exec --filter @edge-matte/worker -- vitest run --config vitest.config.ts && vp exec --filter @edge-matte/worker -- vitest run --config vitest.stryker.config.ts && wp lint --files apps/workers/src/adapters/cloudflare/images-binding.ts apps/workers/src/adapters/cloudflare/cf-image-segment-provider.ts apps/workers/src/adapters/cloudflare/png-matte-edge-cleaner.ts apps/workers/test/cf-image-segment-provider.test.ts apps/workers/test/png-matte-edge-cleaner.test.ts apps/workers/test/security-and-assets.test.ts","exit_code":0,"kind":"integration","result":"pass","target_files":["apps/workers/src/adapters/cloudflare/images-binding.ts","apps/workers/src/adapters/cloudflare/cf-image-segment-provider.ts","apps/workers/src/adapters/cloudflare/png-matte-edge-cleaner.ts","apps/workers/test/cf-image-segment-provider.test.ts","apps/workers/test/png-matte-edge-cleaner.test.ts","apps/workers/test/security-and-assets.test.ts"],"ts":"2026-12-01T20:50:18.000Z"}]
```
**Wave:** 1
**Lane:** worker-adapters
**Depends:** None

Update `apps/workers/src/adapters/cloudflare/images-binding.ts` and `cf-image-segment-provider.ts` to request `.transform({ segment: "foreground", width: 2048, height: 2048, fit: "scale-down" }).output({ format: "image/png" })` and race in-flight stages against `signal` abort events; harden `apps/workers/src/adapters/cloudflare/png-matte-edge-cleaner.ts` with full 33-byte `IHDR` subset validation, bounded `IDAT` inflation, and 2-row scratch unfiltering; and add behavioral/golden tests in `apps/workers/test/cf-image-segment-provider.test.ts`, `apps/workers/test/png-matte-edge-cleaner.test.ts`, and `apps/workers/test/security-and-assets.test.ts`.

**Acceptance:**
- [x] `CfImageSegmentProvider.removeBackground` races `images.input(input.stream()).transform({ segment: "foreground", width: 2048, height: 2048, fit: "scale-down" }).output({ format: "image/png" })`, `response.blob()`, and `cleanPngMatteEdges` against an abort-event listener on `signal` (cleaning up listeners in `finally`), converts JPEG/WebP/PNG inputs to PNG before matte cleanup, and maps mid-flight aborts, binding errors, or PNG post-processing errors to `502 background_provider_failed`.
- [x] `cleanPngMatteEdges` parses `width`, `height`, `bitDepth`, `colorType`, `compression`, `filter`, and `interlace` from `input.slice(0, 33)`, cleans `8-bit` RGB/RGBA non-interlaced PNGs up to and including exact `4,194,304` pixels (`2048x2048`) and exact `height * (1 + width * channels)` inflated bytes (asserting output dimensions), returns byte-identical `input` when valid `IHDR` falls outside `{ bitDepth: 8, colorType: 2 | 6, compression: 0, filter: 0, interlace: 0, pixels <= 4_194_304 }` (including `4,194,305` pixels, 16-bit, and interlaced), and rejects zero/truncated headers, missing `IEND`, and `+1`-byte oversized `IDAT` streams across PNG filter types `0..4`.
- [x] `apps/workers/test/security-and-assets.test.ts` uses the typed `flipHorizontalAsPng` `ImageTransformer` method on `ProcessImageJobDeps`, and all worker unit and `workerd` pool tests pass.

#### Task 1.3: Harden client HTTPS link, formatter ignore, wp test scripts, Playwright Ubuntu 26.04 support, and changeset
<!-- wp-blueprint-task-v1 {"id":"86a3c4eb-f68d-4705-bd3e-8ad592baeae7","ref":"1.3"} -->

**Status:** done
**Verification:**

```webpresso-evidence-v1
[{"command":"vp run test && vp run --filter @edge-matte/e2e e2e:run -- --suite upload-delete && wp lint --files apps/client/src/ui.ts apps/client/test/ui.test.ts test/workspace-scaffold.test.ts && vp run changeset:status","exit_code":0,"kind":"integration","result":"pass","target_files":[".prettierignore","test/workspace-scaffold.test.ts","apps/client/src/ui.ts","apps/client/test/ui.test.ts","apps/client/package.json","apps/e2e/package.json","infra/package.json","package.json","pnpm-lock.yaml",".changeset/harden-pipeline-and-docs.md"],"ts":"2026-12-01T20:50:38.000Z"}]
```
**Wave:** 1
**Lane:** client-devex
**Depends:** None

Upgrade the LinkedIn footer URL to HTTPS in `apps/client/src/ui.ts` and `apps/client/test/ui.test.ts`, exclude `blueprints/` in `.prettierignore` with a regression test in `test/workspace-scaffold.test.ts`, replace the retired `wp test --file vitest.config.ts` flag with `wp test` in `apps/client/package.json`, `apps/e2e/package.json`, and `infra/package.json`, upgrade `@playwright/test` to `^1.65.2` in `package.json`, `apps/e2e/package.json`, and `pnpm-lock.yaml` for Ubuntu 26.04 CI runners, and add `.changeset/harden-pipeline-and-docs.md` (`"edge-matte": patch`).

**Acceptance:**
- [x] `apps/client/src/ui.ts` and `apps/client/test/ui.test.ts` use `https://www.linkedin.com/in/ozberk-ercin/` with zero `http://` external links, and `.prettierignore` excludes both `AGENTS.md` and `blueprints/` (asserted in `test/workspace-scaffold.test.ts`).
- [x] `apps/client/package.json`, `apps/e2e/package.json`, and `infra/package.json` set `"test": "wp test"`, `package.json` and `apps/e2e/package.json` (plus `pnpm-lock.yaml`) upgrade `@playwright/test` to `^1.65.2` (verified `ubuntu26.04-x64` Chromium + native-deps mappings in `playwright-core@1.65.2`), and `playwright install chromium`, hermetic `vp run test`, and Playwright `upload-delete` browser E2E all exit 0.
- [x] `.changeset/harden-pipeline-and-docs.md` records a `patch` changeset for `edge-matte`.

## Wave 2: 2

<!-- wp-blueprint-wave-v1 {"id":"4b762331-2809-4704-ba70-7ed6af8d0cab","ref":"2","title":"2"} -->

#### Task 2.1: Reconcile architecture and contributor docs and lock drift assertions
<!-- wp-blueprint-task-v1 {"id":"c0511708-2418-45fa-9d6e-1d4e31e264d6","ref":"2.1"} -->

**Status:** done
**Verification:**

```webpresso-evidence-v1
[{"command":"node --test \"test/**/*.test.ts\" && wp audit architecture-drift --root . && wp audit docs-frontmatter && bun scripts/audit-blueprint-link-policy.ts && wp lint --files test/check-architecture-drift.test.ts","exit_code":0,"kind":"integration","result":"pass","target_files":["docs/architecture.md","README.md","CONTRIBUTING.md","VISION.md","AGENTS.md","docs/research/2026-05-27-cloudflare-native-image-transform-service.md","docs/research/2026-05-28-background-removal-cloudflare-workers.md","test/check-architecture-drift.test.ts"],"ts":"2026-12-01T20:50:53.000Z"}]
```
**Wave:** 2
**Lane:** docs-governance
**Depends:** Task 1.1, Task 1.2, Task 1.3

Reconcile `docs/architecture.md`, `README.md`, `CONTRIBUTING.md`, `VISION.md`, `AGENTS.md`, `docs/research/2026-05-27-cloudflare-native-image-transform-service.md`, and `docs/research/2026-05-28-background-removal-cloudflare-workers.md` with the live implementation and verified `docs/architecture.contract.json`, populate the subsystem escalation map in `AGENTS.md`, preserve existing parity locks in `docs/release.md`, and extend `test/check-architecture-drift.test.ts` with positive and forbidden-substring assertions.

**Acceptance:**
- [x] `docs/architecture.md`, `README.md`, `CONTRIBUTING.md`, and `VISION.md` accurately describe `CfImageSegmentProvider` (`env.IMAGES` `.transform({ segment: "foreground", width: 2048, height: 2048, fit: "scale-down" }).output({ format: "image/png" })`), `CloudflareImagesTransformer.flipHorizontalAsPng` (`env.IMAGES` `.transform({ flip: "h" }).output({ format: "image/png" })`), the `8 MiB` (`413 file_too_large`) upload limit, bounded PNG matte cleanup, two-write inline metadata persistence, 10-phase UI state machine (`apps/client/src/state.ts`), `happy-dom` client tests (`apps/client/package.json`), and explicit `wp setup` bootstrap, while preserving all phrases asserted by `test/release-docs-parity.test.ts` and `test/workspace-scaffold.test.ts`.
- [x] `test/check-architecture-drift.test.ts` verifies `docs/architecture.contract.json` alongside active Markdown docs and asserts that `README.md`, `CONTRIBUTING.md`, `VISION.md`, `AGENTS.md`, `docs/architecture.md`, `docs/research/2026-05-27-cloudflare-native-image-transform-service.md`, and `docs/research/2026-05-28-background-removal-cloudflare-workers.md` contain zero occurrences of `task.pdf`, `segment-tmp`, `postinstall runs wp setup`, `YC company`, `interview exercise`, or `populate escalation map`.
- [x] `node --test "test/**/*.test.ts"`, `wp audit architecture-drift --root .`, `wp audit docs-frontmatter`, `bun scripts/audit-blueprint-link-policy.ts`, and `wp lint` all exit 0.

## Completion Summary

### Deliverables

Exact MIME-to-magic-byte validation (`PNG` 8-byte signature, `JPEG` `FF D8 FF`, `WebP` `RIFF....WEBP`), constant-time SHA-256 delete-token verification, and crash-safe two-write inline metadata persistence in `apps/workers/src/core/`.
`IMAGES` `2048x2048` `scale-down` PNG foreground segmentation with abort-listener deadline racing in `CfImageSegmentProvider` and 33-byte `IHDR` subset validation + bounded `IDAT` inflation + two-row scratch unfiltering in `png-matte-edge-cleaner.ts`.
`.prettierignore` `blueprints/` exclusion, `@playwright/test` `^1.65.2` upgrade for Ubuntu 26.04 CI runners, HTTPS LinkedIn footer URL in `apps/client`, canonical `wp test` scripts across `apps/client`, `apps/e2e`, and `infra`, and `.changeset/harden-pipeline-and-docs.md`.
Reconciled `docs/architecture.md`, `README.md`, `CONTRIBUTING.md`, `VISION.md`, `AGENTS.md`, and `docs/research/*.md` locked by `test/check-architecture-drift.test.ts` and `test/workspace-scaffold.test.ts`.

### Impact

Prevents MIME/container spoofing, races in-flight segmentation stages against the 10s provider deadline, and bounds Worker isolate memory usage during PNG matte cleanup within ~56 MiB peak while ensuring >4 MP uploads still receive matte edge cleanup.
Reduces synchronous inline R2 metadata writes from five to two without losing pre-upload job bookkeeping or deleting blobs on ambiguous terminal `ready` metadata errors.
Restores green `CI/e2e` on Ubuntu 26.04 runners without modifying CODEOWNERS-protected workflows, protects sealed review artifacts from Prettier digest drift, and locks live runtime/UI invariants under automated contract tests.

## Trust Dossier

### Readiness Verdict

- promotion-ready: true
- unresolved-count: 0
- verified-at: 2026-12-01T20:47:36.600Z
- trust-gate-version: v1

### Material Claims

| ID | Claim | Evidence |
| --- | --- | --- |
| C1 | `processImageJob` enforces `MAX_UPLOAD_BYTES` (`8 MiB` -> `413 file_too_large`), currently validates `RIFF` without `WEBP` bytes 8..11, and writes `jobs/{id}.json` five times synchronously per inline upload; Pulumi in `infra/src/resources/lifecycle.ts` expires `jobs/` and `images/` prefixes independently by object age. | repo:apps/workers/src/core/process-image-job.ts |
| C2 | `CfImageSegmentProvider` invokes `env.IMAGES.input(input.stream()).transform({ segment: "foreground" }).output({ format: "image/png" })` followed by `cleanPngMatteEdges`, whereas `docs/architecture.md` and `README.md` still claim a `/internal/raw/segment-tmp/*` sub-request. | repo:apps/workers/src/adapters/cloudflare/cf-image-segment-provider.ts |
| C3 | `apps/workers/vitest.stryker.config.ts` executes worker unit tests under Node `pool: "forks"`, requiring `core/image-job.ts` constant-time digest checks to avoid `workerd`-only `crypto.subtle.timingSafeEqual`. | repo:apps/workers/vitest.stryker.config.ts |
| C4 | `apps/e2e/journeys/smoke.smoke.test.ts` asserts `/health` returns `{ status: "ok", version: "0.1.0" }` matching `apps/workers/package.json`, while `scripts/sync-release-metadata-version.ts` syncs root `package.json` (`edge-matte`). | repo:apps/e2e/journeys/smoke.smoke.test.ts |
| C5 | `test/thin-consumer-contract.test.ts` requires `package.json` scripts in `apps/{client,e2e}` and `infra` to match `/^wp test\b/u`, and `test/workspace-scaffold.test.ts` asserts `postinstall` is `undefined`. | repo:test/thin-consumer-contract.test.ts |
| C6 | `apps/client/src/state.ts` defines 10 `UiPhase` union variants (`idle`, `result-loading`, `result-missing`, `preview`, `uploading`, `processing`, `ready`, `confirm-delete`, `deleted`, `error`), and `apps/client/package.json` uses `happy-dom`. | repo:apps/client/src/state.ts |
| C7 | `docs/architecture.contract.json` enforces `edge-matte.ozby.dev` and `Webpresso` + `vite-plus` rules without encoding `segment-tmp` or inline write counts. | repo:docs/architecture.contract.json |
| C8 | `apps/e2e/vitest.config.ts` uses `@webpresso/app-config/vitest/node` (`src/**/*.test.ts` hermetic unit tests only, excluding live `journeys/`), and Promotion Gates admit only single-file `wp format --check --files` or `wp test --files` targets executable without prebuilt `apps/client/dist`. | repo:apps/e2e/vitest.config.ts |
| C9 | `.prettierignore` currently excludes only `AGENTS.md` (causing `vp fmt` to reformat `blueprints/**/review-artifacts/*.md`), while `playwright-core@1.65.2` (`package/lib/coreBundle.js`, inspected from npm registry tarball) defines `hostPlatform: "ubuntu26.04-x64"`, `deps["ubuntu26.04-x64"]`, and Chrome-for-Testing URLs missing from `1.60.0`. | repo:.prettierignore |
| C10 | `CloudflareImagesTransformer.flipHorizontalAsPng` in `apps/workers/src/adapters/cloudflare/images-transformer.ts` invokes `env.IMAGES.input(input.stream()).transform({ flip: "h" }).output({ format: "image/png" })`. | repo:apps/workers/src/adapters/cloudflare/images-transformer.ts |

### Material Decisions

| ID | Decision | Chosen option | Rejected alternatives | Rationale |
| --- | --- | --- | --- | --- |
| D1 | Constant-time delete-token verification across runtimes | Portable constant-time `Uint8Array` XOR comparison on SHA-256 hex digests inside `apps/workers/src/core/image-job.ts`. | `crypto.subtle.timingSafeEqual` (unavailable in Node.js `forks` pool) or `node:crypto` import in `core/` (leaks Node runtime dependency into pure hexagonal core). | Preserves zero-platform-import hexagonal purity in `core/` and runs identically in Cloudflare `workerd` and Node `pool: "forks"` mutation runners. |
| D2 | Bounded PNG matte cleanup for >4 MP uploads within 128 MB isolate limit | Downscale segment inputs via `IMAGES` (`.transform({ segment: "foreground", width: 2048, height: 2048, fit: "scale-down" }).output({ format: "image/png" })`), race in-flight promises against `signal` abort events, validate all 7 `IHDR` fields from `input.slice(0, 33)` (`8-bit RGB/RGBA`, non-interlaced, `<= 4,194,304` px), and cap `IDAT` inflation at `height * (1 + width * channels)` bytes. | Skipping matte cleanup above 4 MP without `IMAGES` `scale-down` (silently disables cleanup on phone photos) or unbounded `IDAT` inflation (risks 128 MB isolate OOM). | Guarantees JPEG/WebP/PNG >4 MP photos receive PNG matte edge cleanup while bounding worst-case 2048x2048 RGBA transient memory (<=8 MiB PNG + 16 MiB inflated + 16 MiB RGBA + 16 MiB re-encode scanlines = ~56 MiB) well under the 128 MB Worker isolate ceiling. |
| D3 | Crash-safe inline metadata persistence | Two-write inline persistence (`repository.create(uploading)` before `putOriginal`, then one terminal `repository.update(ready)` after `putProcessed`), preserving blobs and returning `500 storage_failed` if the terminal `ready` update throws. | Blob-first single metadata write (loses pre-upload job bookkeeping and risks deleting blobs under a committed `ready` record) or keeping 5 sequential R2 writes per request. | Eliminates 3 unobservable intermediate R2 writes per upload while recording pre-upload job bookkeeping / `failed` status and preventing post-commit blob deletion on ambiguous `ready` write errors (with Pulumi prefix lifecycle rules independently expiring stale `jobs/` and `images/` objects). |
| D4 | Ubuntu 26.04 CI runner compatibility and sealed review-artifact protection | Upgrade `@playwright/test` to `^1.65.2` in `package.json`, `apps/e2e/package.json`, and `pnpm-lock.yaml`, and add `blueprints/` to `.prettierignore`. | Pinning `runs-on: ubuntu-24.04` in `.github/workflows/ci.yml` (blocked by `.github/CODEOWNERS` external review requirement) or leaving `blueprints/` unignored by Prettier. | Restores green `CI/e2e` on GitHub Actions `ubuntu-latest` (`ubuntu26.04-x64`) without touching CODEOWNERS-gated `.github/workflows/**` and prevents `vp fmt` from invalidating SHA-256 digests of sealed review artifacts. |

### Promotion Gates

| Gate | Command | Expected outcome | Last result |
| --- | --- | --- | --- |
| Core pipeline formatting | wp format --check --files apps/workers/src/core/process-image-job.ts | pass | pass at 2026-12-01T20:47:13.580Z [command 275339445caa8213] |
| Architecture doc formatting | wp format --check --files docs/architecture.md | pass | pass at 2026-12-01T20:47:13.580Z [command d296750861a715f1] |
| Client UI unit suite | wp test --files apps/client/test/ui.test.ts | pass | pass at 2026-12-01T20:51:27.675Z [command 5dfe065a64a3fd83] |
| Hermetic E2E manifest unit suite | wp test --files apps/e2e/src/e2e-suite-manifest.test.ts | pass | pass at 2026-12-01T20:51:27.675Z [command 4abc3caa723e81c3] |

### Residual Unknowns

None.
