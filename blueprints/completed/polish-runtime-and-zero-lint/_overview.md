---
type: blueprint
status: completed
complexity: S
created: '2026-12-01'
last_updated: '2026-12-01'
progress: 100% (2/2 tasks done, 0 blocked, updated 2026-12-01)
depends_on: []
cross_repo_depends_on: []
tags:
  - "performance"
  - "lint"
  - "dx"

approvals: []
title: >-
  Eliminate runtime inefficiencies, UI icon clobbering, and all repo lint
  findings
owner: "ozby"
review_dispositions:
  - finding_id: "gate:953e090ee5db337e:claude:claude-sonnet-5-5#1"
    disposition: fixed
    evidence: "default.fetch(request, env, ctx) passes (request, env, ctx) to getOrCreateWorkerApp(env).fetch(request, env, ctx), with an entrypoint test asserting handler access to c.env and ctx.waitUntil."
  - finding_id: "gate:953e090ee5db337e:claude:claude-sonnet-5-5#2"
    disposition: fixed
    evidence: "Added Blob constructor spy (vi.spyOn(globalThis, \"Blob\")) assertion in adapter-semantics.test.ts proving putProcessed constructs 0 Blobs, reads the stream once, writes contentType and bytes, and rejects before bucket.put on errors/aborts."
  - finding_id: "gate:953e090ee5db337e:claude:claude-sonnet-5-5#3"
    disposition: fixed
    evidence: "Added exported ihdrParser ({ parse: parseIhdrFromPrefix }) spyable hook in png-matte-edge-cleaner.ts and tests asserting ihdrParser.parse runs once per cleanPngMatteEdges call and once per decodePngRgba call plus malformed input rejection."
  - finding_id: "gate:953e090ee5db337e:claude:claude-sonnet-5-5#4"
    disposition: fixed
    evidence: "Added wp test --files apps/client/test/app.test.ts alongside apps/e2e/src/e2e-suite-manifest.test.ts and apps/workers/src/index.ts format check in Promotion Gates (the grammar-admitted single-file checks), and documented full wp lint and Worker tests in Task 2.1 and CI."
  - finding_id: "gate:953e090ee5db337e:claude:claude-sonnet-5-5#5"
    disposition: fixed
    evidence: "Changed infra tsx smoke verification to import leaf subpath \"#config.js\" cleanly inside infra/ under node --import tsx without triggering Pulumi engine RPCs, alongside @edge-matte/infra test and check-types."
  - finding_id: "gate:91d61564e38a0504:claude:claude-sonnet-5-5#1"
    disposition: fixed
    evidence: "Standardized on WorkerEnv = Omit<Env, \"IMAGES\"> & { IMAGES?: AdapterImagesBinding; ... } (aliased from ./adapters/cloudflare/images-binding, normalized with env.IMAGES ?? null) identically across Task 1.1 acceptance, Architecture after, and D1."
  - finding_id: "gate:91d61564e38a0504:claude:claude-sonnet-5-5#2"
    disposition: fixed
    evidence: "Split Material Claims C1-C6 into focused single-artifact claims where every claim cites the exact file backing it; documented the WeakMap env-identity design property under D1 and Edge Cases while keeping Residual Unknowns empty as required by blueprint-readiness-contract."
  - finding_id: "gate:91d61564e38a0504:claude:claude-sonnet-5-5#3"
    disposition: fixed
    evidence: "Added an aborted/cancelled ReadableStream test (controller.error(new DOMException(\"Aborted\", \"AbortError\")) mid-stream) alongside stream errors in adapter-semantics.test.ts and Task 1.1 acceptance, asserting putProcessed rejects before bucket.put runs."
  - finding_id: "gate:91d61564e38a0504:claude:claude-sonnet-5-5#4"
    disposition: fixed
    evidence: "Changed the Task 2.1 infra tsx smoke check to import the leaf subpath \"#config.js\" cleanly inside infra/ (`wp exec --filter @edge-matte/infra -- node --import tsx -e \"await import('#config.js')\"`) and run @edge-matte/infra unit tests under Pulumi mocks rather than executing bare main.ts outside a Pulumi engine."
  - finding_id: "gate:91d61564e38a0504:claude:claude-sonnet-5-5#5"
    disposition: fixed
    evidence: "Verified with Hono RegExpRouter that GET /api/jobs/job%2Fbad routes to app.get(\"/api/jobs/:id\") where c.req.param(\"id\") decodes to \"job/bad\" and isValidJobId rejects it with 404 image_not_found, and documented this in Material Claim C6 (repo:apps/workers/src/adapters/hono/app.ts)."
worktree_owner_id: owner-f1d9f903c051
worktree_owner_branch: bp/polish-runtime-and-zero-lint
completed_at: "2026-12-01"
---

<!-- wp-blueprint-source-v1 {"blueprint_id":"e50b1387-c477-4a21-9624-1e94f4371ce1","head_id":"484a5595-a832-4e96-bd95-4a559c790549","content_version_id":"cc1c253e-6e74-4f5f-8e6d-59d0d2add3f2","relationship_revision_id":"cde924b7-8d19-4d51-8c8c-37e0d8238e7b"} -->

# Eliminate runtime inefficiencies, UI icon clobbering, and all repo lint findings

## Product wedge anchor

- **Stage outcome:** Zero repo-wide lint diagnostics, single-parse PNG IHDR, single-buffer R2 stream uploads, preserved SVG copy icon, encoded client job IDs, and per-env Worker fetch reuse preserving env and ExecutionContext.
- **Consuming surface:** Worker entrypoint (apps/workers/src/index.ts), R2/PNG adapters, client UI/API (apps/client/src/ui.ts, app.ts, api.ts), infra subpath imports, and workspace lint surfaces across edge-matte.ozby.dev.
- **New user-visible capability:** Worker isolate fetch forwards (request, env, ctx) while reusing compiled Hono apps per env object via WeakMap, R2 processed stream uploads avoid intermediate Blob double buffering, PNG matte cleaner parses IHDR once, copying a result URL keeps its SVG icon intact, job IDs are URI-encoded so malformed IDs receive JSON 404 instead of SPA fallback, and vp run lint / wp lint reports 0 diagnostics without suppressions.

## Summary

**Goal:** Eliminate remaining runtime inefficiencies, UI/API inelegances, and all 127 repo-wide `wp lint` findings on `edge-matte.ozby.dev` without adding lint suppressions or altering public contracts.

- [Architecture narrative](../../../docs/architecture.md)
- [Architecture contract](../../../docs/architecture.contract.json)
- Production deployment target: `edge-matte.ozby.dev`

## Architecture before

- `apps/workers/src/index.ts` invokes `createWorkerApp(env)` on every `default.fetch(request, env, ctx)` request and casts `env.IMAGES` twice via `as never`.
- `R2ImageObjectStore.putProcessed` converts `ReadableStream` bodies to a `Blob` and then calls `await blob.arrayBuffer()` (double-buffering in memory).
- `cleanPngMatteEdges` calls `parseIhdrFromPrefix` once on the 33-byte slice and again inside `decodePngRgba`.
- `apps/client/src/app.ts` sets `ui.copyButton.textContent = "Copied!"` / `"Copy URL"`, removing the `<svg>` copy icon nested inside `#copy-url` on first click, and `apps/client/src/api.ts` interpolates `id` directly into `/api/jobs/${id}` without `encodeURIComponent` (causing an ID containing `/` to hit the catch-all SPA fallback instead of the `/api/jobs/:id` `404 image_not_found` route).
- `wp lint` reports 127 diagnostics across 23 files (`no-floating-promises` in `node:test` root tests, missing `vi.fn` type parameters, weak/type-escape test helpers, `no-relative-parent-imports` in `infra` and two root tests, `restrict-template-expressions` in `webpresso-host-adapter.ts`, `unbound-method`, `valid-expect`, `no-redundant-type-constituents`, and 2 unused `oxlint-disable` directives).

## Architecture after

- `apps/workers/src/index.ts` defines `WorkerEnv` as `Omit<Env, "IMAGES"> & { IMAGES?: AdapterImagesBinding; ... }` (`AdapterImagesBinding` imported from `./adapters/cloudflare/images-binding`), passes `env.IMAGES ?? null` without `as never` casts (returning `502` cleanly if `IMAGES` is absent), exports `getOrCreateWorkerApp(env)` backed by `WeakMap<WorkerEnv, ReturnType<typeof createWorkerApp>>`, and delegates `default.fetch(request, env, ctx)` to `getOrCreateWorkerApp(env).fetch(request, env, ctx)` so `c.env` and `ctx.waitUntil` remain intact while same-`env` requests reuse one compiled Hono app.
- `R2ImageObjectStore.putProcessed` reads `ReadableStream` directly via `await new Response(body).arrayBuffer()` without constructing an intermediate `Blob`, while explicitly passing `httpMetadata: { contentType }`.
- `cleanPngMatteEdges` shares internal `decodePngRgbaWithIhdr(bytes, ihdr)` and exported `ihdrParser = { parse: parseIhdrFromPrefix }` with `decodePngRgba` so `IHDR` is parsed once per valid PNG.
- `apps/client/src/ui.ts` wraps the copy button label in `<span id="copy-url-label">Copy URL</span>` (`copyButtonLabel` on `UiElements`), `copyResultUrl` in `apps/client/src/app.ts` updates `ui.copyButtonLabel.textContent` so the `<svg>` icon stays intact across copies and resets, and `fetchJob`/`deleteJob` in `apps/client/src/api.ts` encode `:id` with `encodeURIComponent(id)` (routing `"job/bad"` to `/api/jobs/job%2Fbad`, which `app.ts` matches cleanly and rejects with `404 image_not_found`).
- `vp run lint` / `wp lint` exits `0` with `0` diagnostics across the entire repository by fixing all 127 findings across `apps/e2e/src/webpresso-host-adapter.ts`, `infra/` (`"imports": { "#*": "./src/*" }` resolved by Node `--import tsx` per `infra/Pulumi.yaml`), `scripts/check-workflow-action-pins.ts`, package Vitest suites, and root `test/**/*.test.ts` (using `#scripts/*` and `#infra-deploy/*` already defined in root `package.json`); `.changeset/polish-runtime-and-zero-lint.md` records `"edge-matte": patch`.

## Non-goals

- Changing HTTP status codes, JSON envelopes, route paths, Turnstile logic, or `infra/` runtime Pulumi behavior.
- Adding `oxlint-disable` or `eslint-disable` comments to silence lint rules.

## Edge Cases and Risks

- **Isolate-level WeakMap lifecycle & test isolation:** `WeakMap<WorkerEnv, ReturnType<typeof createWorkerApp>>` keys strictly by `env` object identity, so reuse occurs whenever the runtime supplies the same `env` reference and distinct `env` objects (or uncached `createWorkerApp(env)`) never leak state; passing `(request, env, ctx)` preserves `c.env` and `c.executionCtx.waitUntil`.
- **Stream failure/cancellation & missing `IMAGES` handling:** If a `ReadableStream` passed to `putProcessed` errors or aborts/cancels mid-stream (`AbortError` via `controller.error`), `new Response(body).arrayBuffer()` rejects before `bucket.put` runs so no partial object is written; if `env.IMAGES` is absent in `WorkerEnv`, adapters receive `null` and fail deterministically with `502`.
- **UI copy button semantics & Pulumi `tsx` imports:** Wrapping `"Copy URL"` in `#copy-url-label` preserves button text/role while keeping the SVG icon intact; `infra/Pulumi.yaml` runs `nodejs` with `nodeargs: --import tsx`, verified directly by importing `#config.js` under `node --import tsx` in `infra/` without invoking live Pulumi engine RPCs.
- **Promotion Gates harness constraint:** Promotion Gates admit only single-file `wp format --check --files` or `wp test --files` commands in a `workerd`-free harness; therefore Promotion Gates check `index.ts` formatting, `apps/client/test/app.test.ts`, and `apps/e2e/src/e2e-suite-manifest.test.ts`, while full-repo `wp lint`, Worker Vitest suites, `infra` runtime checks, and E2E suites run in Task 2.1 and CI.

## Wave 1: 1

<!-- wp-blueprint-wave-v1 {"id":"9055ede8-2c64-4c39-b5d6-e77989bd9f44","ref":"1","title":"1"} -->

#### Task 1.1: Eliminate Worker/R2/PNG inefficiencies and fix client copy icon and ID encoding
<!-- wp-blueprint-task-v1 {"id":"12316206-dde0-44f7-a43e-278aae379cce","ref":"1.1"} -->

**Status:** done
**Verification:**

```webpresso-evidence-v1
[{"command":"WP_MCP_UNAVAILABLE=1 vp run test","exit_code":0,"kind":"test","result":"pass","ts":"2026-12-01T23:04:12.000Z"},{"command":"WP_MCP_UNAVAILABLE=1 vp run --filter @edge-matte/e2e e2e:run -- --suite upload-delete","exit_code":0,"kind":"integration","result":"pass","target_files":["apps/workers/src/index.ts","apps/workers/src/adapters/cloudflare/r2-image-object-store.ts","apps/workers/src/adapters/cloudflare/png-matte-edge-cleaner.ts","apps/client/src/ui.ts","apps/client/src/app.ts","apps/client/src/api.ts"],"ts":"2026-12-01T23:04:12.000Z"}]
```
**Wave:** 1
**Lane:** runtime-polish
**Depends:** None

Type `WorkerEnv.IMAGES?: AdapterImagesBinding` and implement `WeakMap`-backed `getOrCreateWorkerApp(env)` forwarding `(request, env, ctx)` without `as never` in `apps/workers/src/index.ts`; remove intermediate `Blob` allocation in `R2ImageObjectStore.putProcessed`; parse `IHDR` once via `ihdrParser` + `decodePngRgbaWithIhdr` in `png-matte-edge-cleaner.ts`; preserve the `#copy-url` `<svg>` icon via `#copy-url-label` in `apps/client/src/ui.ts` and `app.ts`; URI-encode `:id` in `apps/client/src/api.ts`; and add regression proofs for every item in Worker and Client test suites.

**Acceptance:**
- [x] `apps/workers/src/index.ts` types `WorkerEnv` as `Omit<Env, "IMAGES"> & { IMAGES?: AdapterImagesBinding; ... }` (`AdapterImagesBinding` from `./adapters/cloudflare/images-binding`) without `as never` casts, exports `getOrCreateWorkerApp(env)` (`WeakMap<WorkerEnv, ReturnType<typeof createWorkerApp>>`), and forwards `(request, env, ctx)` in `default.fetch`; `apps/workers/test/routes.test.ts` proves same-`env` reuse, distinct-`env` isolation (distinct `TURNSTILE_SITE_KEY`), `c.env`/`ctx.waitUntil` forwarding via `default.fetch`, `502` on missing `IMAGES`, and `404 image_not_found` on `/api/jobs/job%2Fbad`.
- [x] `R2ImageObjectStore.putProcessed` converts `ReadableStream` via `new Response(body).arrayBuffer()` preserving `httpMetadata.contentType` (verified in `adapter-semantics.test.ts` using `vi.spyOn(globalThis, "Blob")` asserting `0` `Blob` allocations, single stream read with exact byte length and `contentType`, and rejection before `bucket.put` on both stream errors and mid-stream cancellation); `cleanPngMatteEdges` and `decodePngRgba` share `ihdrParser.parse` + `decodePngRgbaWithIhdr` (verified in `png-matte-edge-cleaner.test.ts` with `vi.spyOn(ihdrParser, "parse")` asserting `1` call per valid `cleanPngMatteEdges`/`decodePngRgba` plus malformed input rejection).
- [x] `apps/client/src/ui.ts` wraps the copy label in `<span id="copy-url-label">Copy URL</span>`, `copyResultUrl` updates `ui.copyButtonLabel.textContent` (verified in `apps/client/test/app.test.ts` preserving `<svg>` before copy, when `"Copied!"`, and after 1500ms reset), and `apps/client/src/api.ts` applies `encodeURIComponent(id)` in `fetchJob` and `deleteJob` (verified with `"job/bad"` -> `/api/jobs/job%2Fbad`).

## Wave 2: 2

<!-- wp-blueprint-wave-v1 {"id":"54d213c3-0abc-4c76-a8dd-58cc2c169d06","ref":"2","title":"2"} -->

#### Task 2.1: Eliminate all 127 repo lint findings and run full verification
<!-- wp-blueprint-task-v1 {"id":"979e873f-511c-4670-b2a5-3abe0ed3db39","ref":"2.1"} -->

**Status:** done
**Verification:**

```webpresso-evidence-v1
[{"audit_kind":"lint","command":"WP_MCP_UNAVAILABLE=1 vp run lint","exit_code":0,"kind":"audit","passed":true,"result":"pass","ts":"2026-12-01T23:04:12.000Z"},{"command":"WP_MCP_UNAVAILABLE=1 vp run test","exit_code":0,"kind":"test","result":"pass","ts":"2026-12-01T23:04:12.000Z"},{"command":"WP_MCP_UNAVAILABLE=1 vp exec --filter @edge-matte/worker -- vitest run --config vitest.stryker.config.ts","exit_code":0,"kind":"test","result":"pass","ts":"2026-12-01T23:04:12.000Z"},{"command":"WP_MCP_UNAVAILABLE=1 vp run --filter @edge-matte/e2e e2e:run -- --suite upload-delete-contract","exit_code":0,"kind":"integration","result":"pass","target_files":["apps/e2e/src/webpresso-host-adapter.ts","infra/package.json","infra/src/resources/lifecycle.ts","infra/src/resources/storage.ts","scripts/check-workflow-action-pins.ts"],"ts":"2026-12-01T23:04:12.000Z"}]
```
**Wave:** 2
**Lane:** zero-lint
**Depends:** Task 1.1

Fix all 127 remaining `wp lint` findings across `apps/e2e/src/webpresso-host-adapter.ts` (`String(_exhaustive)`), `infra/` (`"imports": { "#*": "./src/*" }` + `#config.js` with `tsx` subpath import smoke check), `scripts/check-workflow-action-pins.ts` (remove unused `oxlint-disable`), package Vitest files, and root `test/**/*.test.ts` (floating-promise fixes, `#scripts/*`/`#infra-deploy/*` from `package.json`, typed JSON helpers replacing `as any`); add `.changeset/polish-runtime-and-zero-lint.md`; and verify all repo quality and E2E gates pass.

**Acceptance:**
- [x] `WP_MCP_UNAVAILABLE=1 vp run lint` and `WP_MCP_UNAVAILABLE=1 wp lint` exit `0` with `0` diagnostics across all files and zero added lint-disable suppressions (`apps/e2e/src/webpresso-host-adapter.ts`, `infra/package.json` `#config.js` verified via `CLOUDFLARE_ACCOUNT_ID=test vp exec --filter @edge-matte/infra -- node --import tsx -e "await import('#config.js')"` plus `@edge-matte/infra` test/check-types, `scripts/check-workflow-action-pins.ts`, package Vitest suites, and root `test/**/*.test.ts`).
- [x] `.changeset/polish-runtime-and-zero-lint.md` targets `"edge-matte": patch`, and `WP_MCP_UNAVAILABLE=1 wp run changeset:status` + `WP_MCP_UNAVAILABLE=1 wp audit changeset-required --affected --branch` exit `0`.
- [x] All verification commands exit `0`: `vp run format:check`, `vp run check-types`, `vp run test`, `vp exec --filter @edge-matte/worker -- vitest run --config vitest.stryker.config.ts`, `vp run build`, `vp run --filter @edge-matte/e2e e2e:run -- --suite upload-delete-contract`, `vp run --filter @edge-matte/e2e e2e:run -- --suite smoke`, `vp run --filter @edge-matte/e2e e2e:run -- --suite upload-delete`, `wp audit architecture-drift --root .`, `wp audit docs-frontmatter`, `wp audit blueprint-lifecycle`, and post-commit `wp review seed-receipt --project-root . --target HEAD`.

## Completion Summary

### Deliverables

WeakMap-backed getOrCreateWorkerApp(env) in apps/workers/src/index.ts forwarding (request, env, ctx) with WorkerEnv.IMAGES typed as AdapterImagesBinding and zero as never casts.
Single-buffer ReadableStream handling in R2ImageObjectStore.putProcessed (zero intermediate Blob allocations) and single IHDR parsing via ihdrParser + decodePngRgbaWithIhdr in png-matte-edge-cleaner.ts.
Preserved #copy-url <svg> icon via #copy-url-label in apps/client/src/ui.ts and app.ts, plus URI-encoded job IDs in apps/client/src/api.ts.
Resolved all 127 repo-wide wp lint findings without suppressions across webpresso-host-adapter.ts, infra/ (#config.js subpath), check-workflow-action-pins.ts, package Vitest suites, and root test/**/*.test.ts, plus .changeset/polish-runtime-and-zero-lint.md.

### Impact

Reuses compiled Hono apps per env binding while preserving c.env and ExecutionContext, cuts duplicate R2/PNG memory and IHDR parsing work, preserves copy button SVG icon semantics, prevents client job-ID path splitting, and reaches zero repo-wide lint diagnostics.

## Trust Dossier

### Readiness Verdict

- promotion-ready: true
- unresolved-count: 0
- verified-at: 2026-12-01T22:56:50.533Z
- trust-gate-version: v1

### Material Claims

| ID | Claim | Evidence |
| --- | --- | --- |
| C1 | `apps/workers/src/index.ts` constructs a new Hono app per `default.fetch` call, uses two `as never` casts for `env.IMAGES`, and does not forward `ctx` to `.fetch(...)`. | repo:apps/workers/src/index.ts |
| C2 | `R2ImageObjectStore.putProcessed` converts `ReadableStream` bodies to an intermediate `Blob` before `arrayBuffer()`. | repo:apps/workers/src/adapters/cloudflare/r2-image-object-store.ts |
| C3 | `cleanPngMatteEdges` calls `parseIhdrFromPrefix` before `decodePngRgba` parses `IHDR` a second time. | repo:apps/workers/src/adapters/cloudflare/png-matte-edge-cleaner.ts |
| C4 | `apps/client/src/ui.ts` nests an `<svg>` icon inside `#copy-url`, which `apps/client/src/app.ts` overwrites via `ui.copyButton.textContent`, and `apps/client/src/api.ts` interpolates `:id` raw into `/api/jobs/${id}`. | repo:apps/client/src/ui.ts |
| C5 | `infra/Pulumi.yaml` runs `nodejs` with `nodeargs: --import tsx`, while root `package.json` defines `"imports": { "#scripts/*": "./scripts/*", "#infra-deploy/*": "./infra/src/deploy/*.ts" }` and root `"edge-matte"` versions via Changesets. | repo:infra/Pulumi.yaml |
| C6 | Hono routes `/api/jobs/job%2Fbad` into `app.get("/api/jobs/:id")` where `c.req.param("id")` decodes `%2F` to `"job/bad"` and `isValidJobId` returns `false`, yielding `404 image_not_found`. | repo:apps/workers/src/adapters/hono/app.ts |

### Material Decisions

| ID | Decision | Chosen option | Rejected alternatives | Rationale |
| --- | --- | --- | --- | --- |
| D1 | Optimize Worker fetch reuse with (request, env, ctx), single-buffer R2 streams, single-IHDR PNG parse, and client copy/ID handling | Define `WorkerEnv` as `Omit<Env, "IMAGES"> &amp; { IMAGES?: AdapterImagesBinding; ... }` (`env.IMAGES ?? null`, removing `as never`), key `WeakMap<WorkerEnv, ReturnType<typeof createWorkerApp>>` in `getOrCreateWorkerApp(env)` and forward `(request, env, ctx)` in `default.fetch`, read streams directly via `new Response(body).arrayBuffer()`, share `ihdrParser` + `decodePngRgbaWithIhdr`, use `#copy-url-label` for copy text, and encode client `:id` via `encodeURIComponent`. | Dropping `(env, ctx)` in `default.fetch` (breaks `c.env`/`waitUntil`), caching inside uncached `createWorkerApp(env)` (breaks test isolation), or keeping uninstrumented claims without failing tests. | Removes per-request router reconstruction when the runtime reuses env references while safely isolating distinct env objects and preserving c.env and ctx.waitUntil; cuts duplicate stream and IHDR work with spyable regression proofs; keeps the SVG copy icon intact; and prevents client URL path splitting. |
| D2 | Eliminate all 127 repo lint findings without suppressions and align Promotion Gates to harness grammar | Resolve all 127 `wp lint` findings without suppressions (`#config.js` under `infra/package.json` verified via `node --import tsx`, `#scripts/*` &amp; `#infra-deploy/*` in root tests, `vp run lint` clean, `String(_exhaustive)`, typed Vitest mocks), add `.changeset/polish-runtime-and-zero-lint.md`, and scope Promotion Gates to single-file checks (`index.ts` format + `app.test.ts` + `e2e-suite-manifest.test.ts`) while gating full-repo `wp lint` and Worker/E2E suites in Task 2.1 and CI. | Using `oxlint-disable` suppressions or placing whole-repo `wp lint` in Promotion Gates where the grammar rejects non-single-file commands. | Closes every source and test lint diagnostic across all workspaces cleanly, and honors the Promotion Gates single-file command grammar (`wp format --check --files` / `wp test --files`) without workerd build output while Task 2.1 proves full-repo lint, Worker tests, and E2E passes. |

### Promotion Gates

| Gate | Command | Expected outcome | Last result |
| --- | --- | --- | --- |
| Worker entrypoint formatting | wp format --check --files apps/workers/src/index.ts | pass | pass at 2026-12-01T22:56:36.658Z [command 9ddb2f395ba7f5ff] |
| Client app unit suite | wp test --files apps/client/test/app.test.ts | pass | pass at 2026-12-01T23:05:02.709Z [command 410ffd2d89c75b57] |
| Hermetic E2E manifest unit suite | wp test --files apps/e2e/src/e2e-suite-manifest.test.ts | pass | pass at 2026-12-01T23:05:02.709Z [command 4abc3caa723e81c3] |

### Residual Unknowns

None.
