---
type: blueprint
title: "Harden Worker HTTP/PNG/R2 performance, client Turnstile/SPA durability, and Playwright lockfile policy"
status: completed
complexity: M
owner: "antigravity"
created: "2026-12-02"
last_updated: "2026-12-01"
tags:
  - "performance"
  - "durability"
  - "workers"
  - "client"
review_dispositions:
  - finding_id: "gate:c4ea72247ab83444:claude:claude-sonnet-5-5#1"
    disposition: fixed
    evidence: "Task 1.2 and D2 specify three flat typed arrays in dominantLowAlphaColor: counts=Uint32Array(4096), firstColor=Int32Array(4096).fill(-1), and seenOrder=Uint16Array(4096) with seenCount, preserving >255 counts, #000000 first pixel, insertion-order ties, and null empty fallback."
  - finding_id: "gate:c4ea72247ab83444:claude:claude-sonnet-5-5#2"
    disposition: fixed
    evidence: "Removed the RGB short-circuit so cleanPngMatteEdges retains full decodePngRgba validation (IHDR subset cap, parseChunks, and inflateBounded decompression-bomb check) for both colorType 2 and colorType 6 PNGs."
  - finding_id: "gate:c4ea72247ab83444:claude:claude-sonnet-5-5#3"
    disposition: fixed
    evidence: "Clarified C2 and Task 1.1: POST /api/jobs accepts multipart/form-data (malformed multipart -> 400 invalid_request), while DELETE /api/jobs/:id requires JSON { deleteToken: string } (empty, malformed, non-object, or missing-token JSON -> 400 invalid_request)."
  - finding_id: "gate:c4ea72247ab83444:claude:claude-sonnet-5-5#4"
    disposition: fixed
    evidence: "Task 1.1 preserves bodyLimit({ maxSize: MAX_UPLOAD_BYTES + 64 * 1024 }) registered BEFORE createTurnstileAbuseGuard, parses c.req.formData() once after bodyLimit, and tests Turnstile-enabled oversized multipart asserting 413 before fetchImpl or repository.create."
  - finding_id: "gate:c4ea72247ab83444:claude:claude-sonnet-5-5#5"
    disposition: fixed
    evidence: "Updated C5, D3, and Task 2.1 for origin/main 77d51c4 (PRs #77-#82 already added CHANGELOG.md and fixed Release): Task 2.1 now pins @playwright/test to 1.65.1 via vp install lockfile regeneration alongside a validated .changeset/harden-runtime-performance.md patch changeset."
  - finding_id: "gate:c4ea72247ab83444:claude:claude-sonnet-5-5#6"
    disposition: fixed
    evidence: "Task 1.3 specifies an entry-time deleting boolean in confirmDelete plus try/finally re-enabling confirmDeleteButton and cancelDeleteButton on every error/completion path, with failed/hung/double-click tests in app.test.ts."
  - finding_id: "gate:d2ace65697aa817d:claude:claude-sonnet-5-5#1"
    disposition: fixed
    evidence: "Removed the RGB short-circuit from Task 1.2, Architecture after, and D2 so cleanPngMatteEdges retains full decodePngRgba validation (IHDR subset cap, parseChunks, and inflateBounded decompression-bomb check) for both colorType 2 and colorType 6 PNGs."
  - finding_id: "gate:d2ace65697aa817d:claude:claude-sonnet-5-5#2"
    disposition: fixed
    evidence: "Added C7 (repo:apps/workers/src/core/image-job.ts createId generates job_<32-hex> matching /^job_[a-zA-Z0-9_-]{1,64}$/u) and assert in routes.test.ts that generated IDs succeed on /api/jobs/:id, /i/:id, /i/:id/original, and DELETE /api/jobs/:id."
  - finding_id: "gate:d2ace65697aa817d:claude:claude-sonnet-5-5#3"
    disposition: fixed
    evidence: "Specified POST /api/jobs reads c.get(\"parsedFormData\") ?? (await parseFormDataOrThrow(c)) so Turnstile-enabled requests parse FormData once in createTurnstileAbuseGuard and Turnstile-disabled requests parse FormData once in the handler, tested in both modes."
  - finding_id: "gate:d2ace65697aa817d:claude:claude-sonnet-5-5#4"
    disposition: fixed
    evidence: "Task 1.2 exports extractIdatBytes in png-matte-edge-cleaner.ts and asserts in png-matte-edge-cleaner.test.ts that single-IDAT PNGs return a view sharing the input buffer (result.buffer === input.buffer) while multi-IDAT PNGs concatenate cleanly."
  - finding_id: "gate:52943b503b17fcd0:claude:claude-sonnet-5-5#1"
    disposition: fixed
    evidence: "Task 2.1 and D3 now explicitly forbid hand-editing pnpm-lock.yaml, require regenerating pnpm-lock.yaml via vp install after updating package.json and apps/e2e/package.json to \"@playwright/test\": \"1.65.1\", and verify playwright/playwright-core 1.65.1 resolution plus vp install --frozen-lockfile."
  - finding_id: "gate:52943b503b17fcd0:claude:claude-sonnet-5-5#2"
    disposition: fixed
    evidence: "Added C8 (repo:CHANGELOG.md) documenting privatePackages: { version: true, tag: false } for root package \"edge-matte\" alongside CHANGELOG.md on 77d51c4, and added vp run changeset:status + wp audit changeset-required --affected --branch to Task 2.1 acceptance."
  - finding_id: "gate:52943b503b17fcd0:claude:claude-sonnet-5-5#3"
    disposition: not-a-blocker
    evidence: "Per C6, apps/workers/test/* requires the @cloudflare/vitest-pool-workers workerd runtime and wrangler configuration rather than standalone single-file Node vitest in the promotion harness; worker route/abuse-guard, PNG boundary, and adapter-semantics suites execute in Task 1.1, Task 1.2, Task 2.1, and CI."
  - finding_id: "gate:52943b503b17fcd0:claude:claude-sonnet-5-5#4"
    disposition: fixed
    evidence: "Added C9 (repo:apps/workers/vitest.stryker.config.ts) establishing the exact workspace-relative vitest config path for Node pool: \"forks\" worker unit execution referenced in Task 2.1."
  - finding_id: "gate:52943b503b17fcd0:claude:claude-sonnet-5-5#5"
    disposition: fixed
    evidence: "Clarified in Task 2.1 and D3 that wp review seed-receipt --project-root . --target HEAD (exiting 0) runs after the commit containing the regenerated pnpm-lock.yaml so HEAD matches the seeded lockfile hash at blueprint_finalize."
progress: 100% (4/4 tasks done, 0 blocked, updated 2026-12-01)
worktree_owner_id: owner-19d41859e02d
worktree_owner_branch: bp/harden-runtime-performance-and-release
completed_at: "2026-12-01"
---

<!-- wp-blueprint-source-v1 {"blueprint_id":"012164f3-4133-4c51-9347-9901962cab11","head_id":"e96f2085-cd15-4203-926f-fbf4bdeca633","content_version_id":"586eb9b8-05e8-46a1-a190-2a707fbb6d48","relationship_revision_id":"fd91208e-e168-4967-b858-e850e7a394e5"} -->

# Harden Worker HTTP/PNG/R2 performance, client Turnstile/SPA durability, and Playwright lockfile policy

## Product wedge anchor

- **Stage outcome:** EdgeMatte runs with zero client/worker contract mismatches, bounded single-parse memory and zero-allocation PNG color bucketing, resilient SPA interactions, and compliant pnpm supply-chain verification.
- **Consuming surface:** Cloudflare Worker HTTP/Hono API, PNG matte cleaner, R2/Images adapters, client SPA (apps/client), and CI/Changesets release configuration on edge-matte.ozby.dev.
- **New user-visible capability:** Browser uploads send the exact cf-turnstile-response field expected by the Worker without double-parsing 8 MiB multipart bodies, exact 8 MiB uploads succeed while malformed multipart/JSON/job-ID requests return deterministic 400/404 responses, PNG matte cleanup eliminates per-pixel string/Map allocations while keeping full structural and decompression-bomb validation, R2 deletion batches into a single RPC, client delete/copy/URL-decode flows resist double-submits and crashes, and @playwright/test is pinned to 1.65.1 for pnpm minimumReleaseAge compliance.

## Summary

**Goal:** Close remaining functionality, performance, durability, and `pnpm minimumReleaseAge` compliance defects across EdgeMatte's Worker HTTP/adapter layer, client SPA, and Playwright/Changesets configuration on `edge-matte.ozby.dev` without touching `.github/workflows/**` or `.github/CODEOWNERS`.

- [Architecture narrative](../../../docs/architecture.md)
- [Architecture contract](../../../docs/architecture.contract.json)
- Production deployment target: `edge-matte.ozby.dev`

## Lane alignment

- **Base revision:** `origin/main` at `77d51c4348d0cdc83b61ba6c093f10b9a7e438d3` (PRs `#77`–`#82` already added `CHANGELOG.md` and fixed `Release` and shared repo-root helpers).
- **Owned by others (explicit non-goals):** Open PR `#67` (`fix/cfprod-pin-drop-issues-permission`) owns legacy workflow pin updates. This blueprint does not modify `.github/workflows/**`, `.github/CODEOWNERS`, `tsconfig.json`, or `scripts/lib/find-repo-root.ts`.

## Decision Summary

- **Principles:**
  1. **Single-parse HTTP boundary:** Keep `bodyLimit({ maxSize: MAX_UPLOAD_BYTES + 64 * 1024 })` registered **before** `createTurnstileAbuseGuard` on `POST /api/jobs` so oversized multipart bodies are rejected with `413 file_too_large` before parsing while exact `8 MiB` files with multipart headers pass `bodyLimit` to `assertSupportedFile`. Parse `c.req.formData()` once (in `createTurnstileAbuseGuard` via `c.set("parsedFormData", formData)` when Turnstile is enabled, or in the `POST /api/jobs` handler via `c.get("parsedFormData") ?? await parseFormDataOrThrow(c)` when disabled). Map malformed `POST /api/jobs` multipart payloads and empty/malformed/non-object `DELETE /api/jobs/:id` JSON payloads to `400 invalid_request`. Validate `:id` (`/^job_[a-zA-Z0-9_-]{1,64}$/u`) before touching R2 on all four `:id` routes.
  2. **Zero-allocation hot paths with preserved validation and semantics:** Retain full `decodePngRgba` (`parseIhdrFromPrefix`, `parseChunks`, `inflateBounded`) validation for both `colorType === 2` and `colorType === 6` PNGs. In `dominantLowAlphaColor`, replace per-pixel string template + `Map` bucketing with three flat typed arrays (`counts = Uint32Array(4096)`, `firstColor = Int32Array(4096).fill(-1)`, `seenOrder = Uint16Array(4096)`) preserving exact `>255` counts, `#000000` black pixels (`0 !== -1`), first-seen insertion-order tie breaking, and `null` fallback when no low-alpha pixels exist. Avoid redundant copies on single-`IDAT` chunks (`extractIdatBytes` returning a shared-buffer `subarray`) and exact `ArrayBuffer` views. Batch R2 `deleteAll` into one `bucket.delete([original, processed])` call and check `response.ok` in `CloudflareImagesTransformer.flipHorizontalAsPng`.
  3. **Client/Worker parity & SPA resilience:** Align `apps/client/src/api.ts` to send `cf-turnstile-response` (locked by a root contract test against `apps/workers/src/adapters/hono/abuse-guard.ts`), guard `decodeURIComponent` on `/r/:id`, use an entry-time `deleting` boolean + `try/finally` button re-enable in `confirmDelete`, keep `submitButton` disabled in `error` phase when `selectedFile === null`, and use a monotonic `copyGeneration` counter + `try/catch` in `copyResultUrl`.
  4. **Supply-chain & release alignment:** Pin `@playwright/test` from `^1.65.2` (published `<24h` ago on `2026-12-01T17:55Z`, tripping `pnpm 11`'s `minimumReleaseAge`) to `1.65.1` (published `2026-11-13`, which already contains `ubuntu26.04-x64` Chromium + native-dependency mappings) in `package.json` and `apps/e2e/package.json`, regenerate `pnpm-lock.yaml` via `vp install` (never hand-editing the lockfile), add `.changeset/harden-runtime-performance.md` (`"edge-matte": patch`, validated via `vp run changeset:status` + `wp audit changeset-required`), and seed the lockfile verification receipt after committing the regenerated lockfile via `wp review seed-receipt --project-root . --target HEAD`.

## Architecture before

- `apps/client/src/api.ts` sends `form.set("turnstileToken", ...)` while `apps/workers/src/adapters/hono/abuse-guard.ts` reads `cf-turnstile-response`, so Turnstile-enabled browser uploads fail with `400 invalid_request`.
- `abuse-guard.ts` calls `c.req.raw.clone().formData()` and `app.ts` calls `c.req.formData()` a second time (doubling memory and CPU on 8 MiB uploads); `bodyLimit({ maxSize: MAX_UPLOAD_BYTES })` rejects exact `8 MiB` multipart uploads due to boundary framing overhead; malformed multipart on `POST /api/jobs` and empty/malformed/non-object JSON on `DELETE /api/jobs/:id` fall through to `500 internal_error`; and `:id` routes query R2 without ID format validation.
- `png-matte-edge-cleaner.ts` allocates per-pixel template strings in `dominantLowAlphaColor` and copies single-`IDAT` buffers; `r2-image-object-store.ts` issues 2 sequential `bucket.delete` calls; and `CloudflareImagesTransformer.flipHorizontalAsPng` does not check `response.ok` or wrap binding errors as `502 image_transform_failed`.
- `apps/client/src/app.ts` throws uncaught `URIError` on malformed `/r/%` paths, lacks an entry-time guard and `try/finally` recovery on `confirmDelete`, leaves `submitButton` enabled in `error` state when `selectedFile === null`, and has unhandled clipboard rejections and overlapping-promise timer races in `copyResultUrl`.
- `package.json` and `apps/e2e/package.json` resolve `@playwright/test@1.65.2`, which violates `pnpm 11`'s 24-hour `minimumReleaseAge` policy during immutable lockfile verification.

## Architecture after

- `apps/client/src/api.ts` sends `cf-turnstile-response` (locked against `TURNSTILE_TOKEN_FIELD` in `abuse-guard.ts` by a root contract test in `test/workspace-scaffold.test.ts`).
- `POST /api/jobs` registers `bodyLimit({ maxSize: MAX_UPLOAD_BYTES + 64 * 1024 })` **before** `createTurnstileAbuseGuard`; `createTurnstileAbuseGuard` parses `c.req.formData()` once and passes it via Hono context (`c.set("parsedFormData", formData)`) when Turnstile is enabled, and `POST /api/jobs` uses `c.get("parsedFormData") ?? (await parseFormDataOrThrow(c))` when disabled; malformed multipart on `POST /api/jobs` and empty/malformed/non-object JSON on `DELETE /api/jobs/:id` return `400 invalid_request`; and `GET /api/jobs/:id`, `GET /i/:id`, `GET /i/:id/original`, and `DELETE /api/jobs/:id` all validate `:id` (`/^job_[a-zA-Z0-9_-]{1,64}$/u`, matching `createId` in `apps/workers/src/core/image-job.ts`) before calling R2, returning `404 image_not_found` for invalid IDs.
- `cleanPngMatteEdges` retains full `decodePngRgba` validation for both `colorType === 2` and `colorType === 6` PNGs; `dominantLowAlphaColor` uses `counts = Uint32Array(4096)`, `firstColor = Int32Array(4096).fill(-1)`, and `seenOrder = Uint16Array(4096)` for zero-allocation exact quantization; `extractIdatBytes` returns a zero-copy `subarray` on single-`IDAT` PNGs and exact `ArrayBuffer` views avoid redundant copies. `R2ImageObjectStore.deleteAll` batches `[original, processed]` in one `bucket.delete(keys)` call and sets `etag` on responses; `CloudflareImagesTransformer.flipHorizontalAsPng` checks `response.ok` and maps non-OK/binding failures to `502 image_transform_failed`.
- `apps/client/src/app.ts` guards `decodeURIComponent` in `parseResultPageId`, uses an entry-time `deleting` boolean + `try/finally` button re-enable in `confirmDelete`, keeps `submitButton` disabled in `error` phase when `selectedFile === null`, and uses a monotonic `copyGeneration` counter + `try/catch` in `copyResultUrl`.
- `package.json` and `apps/e2e/package.json` pin `@playwright/test` to `1.65.1` and `vp install` regenerates `pnpm-lock.yaml` (`playwright` / `playwright-core` `1.65.1`, passing `minimumReleaseAge` while preserving `ubuntu26.04-x64` Chromium support); `.changeset/harden-runtime-performance.md` records `"edge-matte": patch` alongside `CHANGELOG.md`.

## Non-goals

- Modifying `.github/workflows/**`, `.github/CODEOWNERS`, `tsconfig.json`, or `scripts/lib/find-repo-root.ts`.
- Changing public HTTP route paths, JSON field names, `/health` payload, `404 image_not_found` error code, or `"cache-control": "no-store"` on `/i/:id` and `/i/:id/original`.

## Edge Cases and Risks

- **Exact 8 MiB multipart upload & DoS ordering:** `bodyLimit` (`MAX_UPLOAD_BYTES + 64 * 1024`) runs before `createTurnstileAbuseGuard`, so oversized payloads fail `413 file_too_large` before `formData()` parsing, while an exact `8,388,608`-byte file with multipart headers passes `bodyLimit` to `assertSupportedFile`.
- **Full PNG validation & zero-allocation histogram:** Keeping `decodePngRgba` for both `colorType === 2` and `colorType === 6` preserves all `IHDR`, `parseChunks`, and `inflateBounded` decompression-bomb checks, while `dominantLowAlphaColor` preserves exact `>255` counts, black `#000000` first-pixel values, insertion-order tie breaking, and `null` empty-set fallback.
- **Pre-implementation promotion gate deferral:** The 4 Promotion Gates carry `defer: "pre-implementation"` so `blueprint_promote` skips reconstructing the base `77d51c4` lockfile (which resolves `@playwright/test@1.65.2`), and execute at `blueprint_finalize` after the `1.65.1` lockfile commit is created and receipt-seeded via `wp review seed-receipt --project-root . --target HEAD`.

## Wave 1: 1

<!-- wp-blueprint-wave-v1 {"id":"ddcda71e-ac69-47fc-9fb0-15086cfd4e4d","ref":"1","title":"1"} -->

#### Task 1.1: Harden Hono upload framing, single-parse Turnstile guard, JSON errors, and job IDs
<!-- wp-blueprint-task-v1 {"id":"0ec894e8-bc9c-4728-a7c4-b4ea70634d99","ref":"1.1"} -->

**Status:** done
**Verification:**

```webpresso-evidence-v1
[{"command":"WP_MCP_UNAVAILABLE=1 vp run test","exit_code":0,"kind":"test","result":"pass","ts":"2026-12-01T21:57:57.000Z"},{"command":"WP_MCP_UNAVAILABLE=1 vp run --filter @edge-matte/e2e e2e:run -- --suite upload-delete-contract","exit_code":0,"kind":"integration","result":"pass","target_files":["apps/workers/src/adapters/hono/app.ts","apps/workers/src/adapters/hono/abuse-guard.ts","apps/workers/test/routes.test.ts","apps/workers/test/abuse-guard.test.ts"],"ts":"2026-12-01T21:57:02.000Z"}]
```
**Wave:** 1
**Lane:** worker-http-durability
**Depends:** None

Harden `apps/workers/src/adapters/hono/app.ts` and `apps/workers/src/adapters/hono/abuse-guard.ts` with `bodyLimit` framing headroom ordered before single-parse `FormData` handoff via Hono context, `400 invalid_request` mapping for malformed multipart (`POST /api/jobs`) and empty/malformed/non-object JSON (`DELETE /api/jobs/:id`), and pre-R2 job-ID validation across all four `:id` routes, with tests in `apps/workers/test/routes.test.ts` and `apps/workers/test/abuse-guard.test.ts`.

**Acceptance:**
- [x] `POST /api/jobs` registers `bodyLimit({ maxSize: MAX_UPLOAD_BYTES + 64 * 1024 })` before `createTurnstileAbuseGuard`: an exact `8 MiB` multipart upload succeeds (`201`), `8 MiB + 1` byte returns `413 file_too_large`, and a Turnstile-enabled oversized multipart body (`> 8 MiB + 64 KiB`) returns `413 file_too_large` before Turnstile `fetchImpl` or `repository.create` runs.
- [x] `createTurnstileAbuseGuard` parses `c.req.formData()` once (after `bodyLimit`) and hands it via Hono context (`c.set("parsedFormData", formData)`) when Turnstile is enabled, while `POST /api/jobs` reads `c.get("parsedFormData") ?? (await parseFormDataOrThrow(c))` when disabled (tested in both Turnstile-enabled and Turnstile-disabled modes); malformed multipart on `POST /api/jobs` and empty, malformed, non-object, or missing-token JSON on `DELETE /api/jobs/:id` return `400 invalid_request`.
- [x] `GET /api/jobs/:id`, `GET /i/:id`, `GET /i/:id/original`, and `DELETE /api/jobs/:id` accept real `createId`-generated IDs (`/^job_[a-zA-Z0-9_-]{1,64}$/u`) and reject invalid IDs with `404 image_not_found` without invoking R2 repository or object-store methods.

#### Task 1.2: Eliminate PNG cleaner allocations, batch R2 deletes, and harden Images transformer errors
<!-- wp-blueprint-task-v1 {"id":"003b9591-4aad-4b3a-812e-446fba901851","ref":"1.2"} -->

**Status:** done
**Verification:**

```webpresso-evidence-v1
[{"command":"WP_MCP_UNAVAILABLE=1 vp run test","exit_code":0,"kind":"test","result":"pass","ts":"2026-12-01T21:57:57.000Z"},{"audit_kind":"lint","command":"WP_MCP_UNAVAILABLE=1 wp lint --files apps/workers/test/routes.test.ts apps/workers/test/png-matte-edge-cleaner.test.ts apps/workers/test/adapter-semantics.test.ts","exit_code":0,"kind":"audit","passed":true,"result":"pass","ts":"2026-12-01T21:57:30.000Z"}]
```
**Wave:** 1
**Lane:** worker-performance
**Depends:** None

Optimize `apps/workers/src/adapters/cloudflare/png-matte-edge-cleaner.ts` (typed-array histogram preserving insertion order and `#000000`, exported zero-copy `extractIdatBytes`, and exact `ArrayBuffer` view helper while keeping full `decodePngRgba` validation), batch deletes and attach `etag` in `apps/workers/src/adapters/cloudflare/r2-image-object-store.ts`, and harden error handling in `apps/workers/src/adapters/cloudflare/images-transformer.ts`, adding tests in `png-matte-edge-cleaner.test.ts` and `adapter-semantics.test.ts`.

**Acceptance:**
- [x] `dominantLowAlphaColor` uses `counts = Uint32Array(4096)`, `firstColor = Int32Array(4096).fill(-1)`, and `seenOrder = Uint16Array(4096)` (zero per-pixel string/Map allocations), proven by tests for `>255` same-bucket pixels, equal-count ties in both insertion orders, a `#000000` black first pixel, and a fully opaque RGBA image returning `null` / unchanged `input`.
- [x] `cleanPngMatteEdges` retains full `decodePngRgba` validation (IHDR subset cap, `parseChunks`, and `inflateBounded`) for both `colorType === 2` and `colorType === 6` PNGs; `extractIdatBytes` returns a zero-copy `subarray` sharing the input `ArrayBuffer` (`result.buffer === input.buffer`) on single-`IDAT` PNGs and concatenates cleanly on multi-`IDAT` PNGs (asserted in `png-matte-edge-cleaner.test.ts`).
- [x] `R2ImageObjectStore.deleteAll` batches `[original, processed]` into a single `bucket.delete(keys)` call and attaches `etag` on `getObjectResponse` (preserving `cache-control: no-store`); `CloudflareImagesTransformer.flipHorizontalAsPng` checks `response.ok` and wraps non-OK responses or binding errors as `AppError(502, "image_transform_failed")`, verified in `apps/workers/test/adapter-semantics.test.ts`.

#### Task 1.3: Fix client Turnstile field mismatch and SPA URL/clipboard/delete durability
<!-- wp-blueprint-task-v1 {"id":"dee4e4e6-734a-4a93-bbb1-43a4813ad5d9","ref":"1.3"} -->

**Status:** done
**Verification:**

```webpresso-evidence-v1
[{"command":"WP_MCP_UNAVAILABLE=1 vp run test","exit_code":0,"kind":"test","result":"pass","ts":"2026-12-01T21:57:57.000Z"},{"command":"WP_MCP_UNAVAILABLE=1 vp run --filter @edge-matte/e2e e2e:run -- --suite upload-delete","exit_code":0,"kind":"integration","result":"pass","target_files":["apps/client/src/api.ts","apps/client/src/app.ts","apps/client/test/app.test.ts","test/workspace-scaffold.test.ts"],"ts":"2026-12-01T21:57:02.000Z"}]
```
**Wave:** 1
**Lane:** client-durability
**Depends:** None

Fix the client Turnstile field name mismatch in `apps/client/src/api.ts` (with a cross-package contract test in `test/workspace-scaffold.test.ts`), guard malformed `/r/:id` percent-encoding, clipboard rejections/overlapping promises, double-click `confirmDelete` with `try/finally` recovery, and no-file `error` submit state in `apps/client/src/app.ts`, and extend `apps/client/test/app.test.ts`.

**Acceptance:**
- [x] `apps/client/src/api.ts` sends `cf-turnstile-response` (matching `TURNSTILE_TOKEN_FIELD` in `apps/workers/src/adapters/hono/abuse-guard.ts`), verified in `apps/client/test/app.test.ts` and locked by a cross-file contract test in `test/workspace-scaffold.test.ts`.
- [x] `parseResultPageId` in `apps/client/src/app.ts` catches `URIError` on malformed percent-encoded `/r/:id` paths without throwing, and `copyResultUrl` uses a monotonic `copyGeneration` counter + `try/catch` so rejected or overlapping clipboard promises never surface unhandled errors or clear newer feedback early.
- [x] `confirmDelete` uses an entry-time `deleting` boolean + `try/finally` to disable and always re-enable `confirmDeleteButton` and `cancelDeleteButton` across success, failure, and hung/rapid double-click paths, and `submitButton` stays disabled in `error` phase when `selectedFile === null`, verified in `apps/client/test/app.test.ts`.

## Wave 2: 2

<!-- wp-blueprint-wave-v1 {"id":"1c3a42f7-7c49-4cfb-a289-94153f051535","ref":"2","title":"2"} -->

#### Task 2.1: Pin Playwright 1.65.1 for supply-chain policy and verify all pre-merge suites
<!-- wp-blueprint-task-v1 {"id":"ece3b558-701c-472d-92cb-d8e9331fb118","ref":"2.1"} -->

**Status:** done
**Verification:**

```webpresso-evidence-v1
[{"command":"WP_MCP_UNAVAILABLE=1 vp run test","exit_code":0,"kind":"test","result":"pass","ts":"2026-12-01T21:57:57.000Z"},{"command":"WP_MCP_UNAVAILABLE=1 vp exec --filter @edge-matte/worker -- vitest run --config vitest.stryker.config.ts","exit_code":0,"kind":"test","result":"pass","ts":"2026-12-01T21:57:57.000Z"},{"command":"WP_MCP_UNAVAILABLE=1 pnpm install --frozen-lockfile --lockfile-only","exit_code":0,"kind":"test","result":"pass","ts":"2026-12-01T21:57:16.000Z"},{"audit_kind":"architecture-drift","command":"WP_MCP_UNAVAILABLE=1 wp audit architecture-drift --root .","exit_code":0,"kind":"audit","passed":true,"result":"pass","ts":"2026-12-01T21:57:02.000Z"}]
```
**Wave:** 2
**Lane:** release-green-main
**Depends:** Task 1.1, Task 1.2, Task 1.3

Pin `"@playwright/test": "1.65.1"` in `package.json` and `apps/e2e/package.json` and regenerate `pnpm-lock.yaml` via `vp install` (never hand-edited) for `pnpm minimumReleaseAge` compliance while retaining `ubuntu26.04-x64` Chromium support, add and validate `.changeset/harden-runtime-performance.md`, commit source and seed the lockfile verification receipt via `wp review seed-receipt --project-root . --target HEAD`, and run all pre-merge quality, Node `forks` worker unit (`vitest.stryker.config.ts`), build, E2E, and audit suites.

**Acceptance:**
- [x] `package.json` and `apps/e2e/package.json` set `"@playwright/test": "1.65.1"` and `vp install` regenerates `pnpm-lock.yaml` (never hand-edited) so `playwright` and `playwright-core` resolve to `1.65.1`, verified by `vp install --frozen-lockfile` and `node -p "require('@playwright/test/package.json').version"` === `1.65.1`, and after committing the regenerated lockfile `wp review seed-receipt --project-root . --target HEAD` exits `0`.
- [x] `.changeset/harden-runtime-performance.md` targets `"edge-matte": patch` (per `privatePackages.version: true` in the Changesets config), and `vp run changeset:status` + `wp audit changeset-required --affected --branch` both exit `0`.
- [x] All pre-merge verification commands exit 0: `vp run format:check`, `vp run check-types`, `vp run test`, `vp exec --filter @edge-matte/worker -- vitest run --config vitest.stryker.config.ts`, `vp run build`, `vp run --filter @edge-matte/e2e e2e:run -- --suite upload-delete-contract`, `vp run --filter @edge-matte/e2e e2e:run -- --suite smoke`, `vp run --filter @edge-matte/e2e e2e:run -- --suite upload-delete`, `wp audit architecture-drift --root .`, and `wp audit blueprint-lifecycle`.

## Completion Summary

### Deliverables

Single-parse Hono multipart upload guard (abuse-guard.ts + app.ts) with 64 KiB bodyLimit framing headroom ordered before Turnstile verification, malformed JSON/multipart 400 mapping, and pre-R2 job ID validation across all four :id routes.
Zero-allocation typed-array dominantLowAlphaColor histogram preserving >255 counts, #000000 pixels, insertion-order tie breaking, and null fallback; zero-copy single-IDAT extractIdatBytes while retaining full decodePngRgba validation; batched R2 deleteAll with etag preservation; and 502 image_transform_failed mapping in CloudflareImagesTransformer.
Client Turnstile field alignment (cf-turnstile-response with cross-file contract test), guarded decodeURIComponent on /r/:id, entry-time confirmDelete lock with try/finally recovery, error-phase no-file submitButton guard, and generation-counted copyResultUrl clipboard handling.
Pinned @playwright/test to 1.65.1 across root and e2e manifests with vp install lockfile regeneration, verified frozen-lockfile/receipt parity, and added .changeset/harden-runtime-performance.md.

### Impact

Eliminated duplicate 8 MiB multipart FormData parsing, client/worker Turnstile field mismatch, unvalidated R2 job-ID probes, per-pixel PNG string allocations, sequential R2 delete RPCs, and SPA delete/clipboard/URL-decode crash states while keeping strict pnpm minimumReleaseAge compliance.

## Trust Dossier

### Readiness Verdict

- promotion-ready: true
- unresolved-count: 0
- verified-at: 2026-12-01T21:52:11.940Z
- trust-gate-version: v1

### Material Claims

| ID | Claim | Evidence |
| --- | --- | --- |
| C1 | `apps/client/src/api.ts` sends `form.set("turnstileToken", ...)` while `apps/workers/src/adapters/hono/abuse-guard.ts` and `apps/e2e/journeys/production-journey.smoke.test.ts` use `cf-turnstile-response`. | repo:apps/client/src/api.ts |
| C2 | `apps/workers/src/adapters/hono/app.ts` registers `bodyLimit` before `createTurnstileAbuseGuard` with `maxSize: MAX_UPLOAD_BYTES` (zero multipart framing headroom), requires JSON `{ deleteToken }` on `DELETE /api/jobs/:id`, and uses `image_not_found` (`404`, `apps/workers/src/core/errors.ts`) as the sole not-found `ErrorCode` across all four `:id` routes. | repo:apps/workers/src/core/errors.ts |
| C3 | `dominantLowAlphaColor` in `png-matte-edge-cleaner.ts` allocates a string template key per low-alpha pixel and copies single-`IDAT` buffers; `r2-image-object-store.ts` executes two sequential `bucket.delete` calls; `images-transformer.ts` omits `response.ok` checking. | repo:apps/workers/src/adapters/cloudflare/png-matte-edge-cleaner.ts |
| C4 | `apps/client/src/app.ts` calls `decodeURIComponent` unguarded at startup on `/r/:id`, lacks an entry-time `deleting` guard and `try/finally` recovery in `confirmDelete`, enables `submitButton` in `error` phase when `selectedFile === null`, and has no `try/catch` or generation counter in `copyResultUrl`. | repo:apps/client/src/app.ts |
| C5 | `package.json` and `apps/e2e/package.json` declare `"@playwright/test": "^1.65.2"` (published `2026-12-01T17:55Z`, `<24h` old, tripping `pnpm 11` `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION` during immutable verification), whereas `@playwright/test@1.65.1` (published `2026-11-13`) already carries `ubuntu26.04-x64` support and `CHANGELOG.md` is now present on `77d51c4`. | repo:package.json |
| C6 | Promotion Gates execute in a materialized target without `workerd` build/config and admit only single-file `wp format --check --files` or `wp test --files` commands, and support `defer: "pre-implementation"` until `blueprint_finalize`; `workerd` worker suites run in Task 1.1/1.2/2.1 verification and CI. | repo:apps/e2e/vitest.config.ts |
| C7 | `createId` in `apps/workers/src/core/image-job.ts` generates `job_${crypto.randomUUID().replaceAll("-", "")}` (`job_<32-hex>`), which matches `/^job_[a-zA-Z0-9_-]{1,64}$/u` across `/api/jobs/:id`, `/i/:id`, and `/i/:id/original`. | repo:apps/workers/src/core/image-job.ts |
| C8 | Root `"edge-matte"` versions cleanly via Changesets (`privatePackages.version: true`) alongside `CHANGELOG.md`. | repo:CHANGELOG.md |
| C9 | `apps/workers/vitest.stryker.config.ts` runs `@edge-matte/worker` unit tests in Node `pool: "forks"` via `vp exec --filter @edge-matte/worker -- vitest run --config vitest.stryker.config.ts`. | repo:apps/workers/vitest.stryker.config.ts |

### Material Decisions

| ID | Decision | Chosen option | Rejected alternatives | Rationale |
| --- | --- | --- | --- | --- |
| D1 | Ordered bodyLimit, single-parse multipart handling, and strict HTTP boundary validation | Keep `bodyLimit({ maxSize: MAX_UPLOAD_BYTES + 64 * 1024 })` before `createTurnstileAbuseGuard`, parse `c.req.formData()` once via Hono context (`c.get("parsedFormData") ?? parseFormDataOrThrow(c)`), map malformed `POST` multipart and empty/malformed/non-object `DELETE` JSON to `400 invalid_request`, and validate `:id` on all four `:id` routes before R2 calls. | Keeping `c.req.raw.clone().formData()` (doubles peak memory on 8 MiB uploads) or raising `MAX_UPLOAD_BYTES` itself (would violate the 8 MiB file contract). | Prevents oversized multipart DoS before parsing, eliminates 16 MiB double-buffering when Turnstile is enabled, allows exact 8 MiB uploads, prevents 500s on malformed payloads, and stops arbitrary R2 key probes. |
| D2 | Zero-allocation exact PNG bucketing, zero-copy single-IDAT, batched R2 deletes, and checked Images transformer responses | Keep full `decodePngRgba` validation for `colorType` 2 and 6, use `Uint32Array(4096)` + `Int32Array(4096).fill(-1)` + `Uint16Array(4096)` in `dominantLowAlphaColor`, zero-copy single-`IDAT` via `extractIdatBytes`, batch `bucket.delete([original, processed])`, and check `response.ok` in `CloudflareImagesTransformer`. | Short-circuiting RGB before `inflateBounded` (would relax decompression-bomb checks on RGB) or using a single count-only array (would lose first-seen color and tie order). | Preserves byte-identical matte cleaning (including >255 counts, `#000000`, and tie order) and full decompression-bomb protection while cutting Worker CPU/GC pressure, halving R2 delete RPCs, and mapping transform failures to `502 image_transform_failed`. |
| D3 | Pin Playwright 1.65.1 for pnpm minimumReleaseAge compliance and defer promotion gate execution until finalize | Pin `"@playwright/test": "1.65.1"` in `package.json` and `apps/e2e/package.json`, regenerate `pnpm-lock.yaml` via `vp install`, add `.changeset/harden-runtime-performance.md`, seed the receipt at the committed lockfile HEAD via `wp review seed-receipt --project-root . --target HEAD`, and defer Promotion Gates until `blueprint_finalize`. | Relaxing pnpm `minimumReleaseAge` (weakens supply-chain protection) or hand-editing `pnpm-lock.yaml` (breaks integrity/transitive resolution). | Satisfies pnpm 11's 24-hour supply-chain cooldown without relaxing security policy while keeping ubuntu26.04-x64 Chromium support and allowing `blueprint_finalize` to verify the deferred Promotion Gates directly on the committed `1.65.1` tree. |

### Promotion Gates

| Gate | Command | Expected outcome | Last result | Defer |
| --- | --- | --- | --- | --- |
| Worker Hono app formatting | wp format --check --files apps/workers/src/adapters/hono/app.ts | pass | pass at 2026-12-01T21:59:27.880Z [command 4bec9d5d4abb1f0a] | pre-implementation |
| Client API formatting | wp format --check --files apps/client/src/api.ts | pass | pass at 2026-12-01T21:59:27.880Z [command 169421b1f70493fa] | pre-implementation |
| Client app unit suite | wp test --files apps/client/test/app.test.ts | pass | pass at 2026-12-01T21:59:27.880Z [command 410ffd2d89c75b57] | pre-implementation |
| Hermetic E2E manifest unit suite | wp test --files apps/e2e/src/e2e-suite-manifest.test.ts | pass | pass at 2026-12-01T21:59:27.880Z [command 4abc3caa723e81c3] | pre-implementation |

### Residual Unknowns

None.
