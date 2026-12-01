---
type: blueprint
status: completed
complexity: XS
created: '2026-12-01'
last_updated: '2026-12-01'
progress: 100% (1/1 tasks done, 0 blocked, updated 2026-12-01)
depends_on: []
cross_repo_depends_on: []
tags:
  - "security"
  - "workers"

approvals: []
title: Upgrade Hono to 4.13.23 and enforce DELETE bodyLimit
owner: "ozby"
review_dispositions:
  - finding_id: "gate:e4d0949bfa0aef25:claude:claude-sonnet-5-5#1"
    disposition: fixed
    evidence: "Updated claim C4 citing repo:CHANGELOG.md and Changesets privatePackages config versioning root \"edge-matte\" (ignoring @edge-matte/* workspace packages), and added wp run changeset:status + wp audit changeset-required --affected --branch to Task 1.1 acceptance."
  - finding_id: "gate:e4d0949bfa0aef25:claude:claude-sonnet-5-5#2"
    disposition: fixed
    evidence: "Architecture after and Task 1.1 explicitly specify inline method-scoped registration: app.delete(\"/api/jobs/:id\", bodyLimit({ maxSize: DELETE_BODY_LIMIT_BYTES, onError: payloadTooLargeOnError }), handler), not app.use."
  - finding_id: "gate:e4d0949bfa0aef25:claude:claude-sonnet-5-5#3"
    disposition: fixed
    evidence: "Explicitly documented in Architecture after and Edge Cases: DELETE carries { deleteToken } inside the JSON body rather than an auth header, so bodyLimit must run before repository.get(id) and c.req.json() (413 takes precedence over 404/401/400 on >4096-byte payloads)."
  - finding_id: "gate:e4d0949bfa0aef25:claude:claude-sonnet-5-5#4"
    disposition: fixed
    evidence: "Recorded decision D2 and claim C3 detailing the workerd-free materialized Promotion Gates scope and routing %0a/%0d%0a, 413 DELETE boundary, POST 413 regression, and pnpm audit --prod verification to Task 1.1 and CI."
  - finding_id: "gate:e4d0949bfa0aef25:claude:claude-sonnet-5-5#5"
    disposition: fixed
    evidence: "Added 4096-byte pass, 4097-byte 413, and >4096-byte ReadableStream (no Content-Length) 413 test cases to Task 1.1 and routes.test.ts acceptance."
  - finding_id: "gate:e4d0949bfa0aef25:claude:claude-sonnet-5-5#6"
    disposition: fixed
    evidence: "Included explicit POST /api/jobs oversized upload 413 file_too_large regression verification after extracting shared payloadTooLargeOnError."
  - finding_id: "gate:e4d0949bfa0aef25:claude:claude-sonnet-5-5#7"
    disposition: fixed
    evidence: "Added C1 detail confirming hono is declared only in apps/workers/package.json (no other workspace hono/@hono runtime dependencies) and all 14 advisories are in hono <=4.13.15."
worktree_owner_id: owner-481b0f00a52c
worktree_owner_branch: bp/harden-hono-and-delete-limit
completed_at: "2026-12-01"
---

<!-- wp-blueprint-source-v1 {"blueprint_id":"032f1475-a2fc-461b-a2e0-daad5c2ba633","head_id":"15fe79a9-2c5b-406b-891d-01db9d5e6656","content_version_id":"dd8ba1cc-d43e-4e4d-b050-06faf8b355e5","relationship_revision_id":"a2f897da-df6b-4fe7-8fbc-283ab6e8a99f"} -->

# Upgrade Hono to 4.13.23 and enforce DELETE bodyLimit

## Product wedge anchor

- **Stage outcome:** Zero runtime Hono security advisories and bounded DELETE request-body parsing in EdgeMatte Worker.
- **Consuming surface:** Cloudflare Worker Hono runtime (apps/workers/src/adapters/hono/app.ts) and dependency lockfile (apps/workers/package.json, pnpm-lock.yaml) deployed on edge-matte.ozby.dev.
- **New user-visible capability:** Security headers middleware applies consistently even on requests with encoded line-terminator paths (%0a/%0d%0a), all 14 runtime Hono advisories are patched at >=4.13.23, and DELETE /api/jobs/:id enforces a method-scoped 4 KiB bodyLimit before R2 lookup.

## Summary

**Goal:** Remediate two concrete runtime security findings identified after PR #83 on `edge-matte.ozby.dev`: (1) upgrade runtime `hono` from `^4.12.27` (`4.12.33`) to `^4.13.23`, closing all 14 `pnpm audit --prod` runtime `hono` advisories including the `RegExpRouter` wildcard middleware bypass on paths with encoded line terminators; and (2) enforce a method-scoped `4 KiB` (`4096`-byte) `bodyLimit` on `DELETE /api/jobs/:id` before R2 lookup and JSON parsing.

- [Architecture narrative](../../../docs/architecture.md)
- [Architecture contract](../../../docs/architecture.contract.json)
- Production deployment target: `edge-matte.ozby.dev`

## Architecture before

- `apps/workers/package.json` is the only workspace manifest declaring `hono` (`"^4.12.27"`, locked to `4.12.33`, with no `@hono/*` runtime dependencies), carrying 14 advisories in `pnpm audit --prod`, including a `RegExpRouter` bug where `app.use("*", ...)` (`SECURITY_HEADERS` middleware in `apps/workers/src/adapters/hono/app.ts`) is skipped on paths containing encoded line terminators (`%0a`, `%0d`).
- `POST /api/jobs` enforces `bodyLimit`, while `DELETE /api/jobs/:id` has no `bodyLimit` middleware and buffers any JSON body via `c.req.json()` after `repository.get(id)`.

## Architecture after

- `apps/workers/package.json` upgrades `"hono"` to `"^4.13.23"` and `vp install` regenerates `pnpm-lock.yaml` (`4.13.23`, published `2026-11-26`, past `pnpm 11`'s 24h `minimumReleaseAge`), ensuring `app.use("*", ...)` applies `SECURITY_HEADERS` uniformly including on `%0a`/`%0d%0a` paths and closing all 14 runtime `hono` advisories.
- `apps/workers/src/adapters/hono/app.ts` defines `DELETE_BODY_LIMIT_BYTES = 4 * 1024`, extracts a shared `payloadTooLargeOnError` handler reused by both `POST /api/jobs` and `DELETE /api/jobs/:id`, and registers `bodyLimit({ maxSize: DELETE_BODY_LIMIT_BYTES, onError: payloadTooLargeOnError })` inline on `app.delete("/api/jobs/:id", ...)` (method-scoped to `DELETE` only, not `app.use`) before the handler so `> 4096`-byte bodies fail with `413 file_too_large` before `repository.get(id)` or `c.req.json()` (since `{ deleteToken }` authentication lives inside the JSON body).
- `.changeset/fix-security-hono-delete-limit.md` records `"edge-matte": patch` (versioning root `edge-matte` via Changesets alongside `CHANGELOG.md`).

## Non-goals

- Modifying `@pulumi/pulumi` transitive CLI advisories in `infra/` (build/deploy CLI only, not shipped in Worker/client bundles).
- Changing `POST /api/jobs` upload limits, valid `<= 4096`-byte `DELETE /api/jobs/:id` behavior, error codes, or `SECURITY_HEADERS` directives.

## Edge Cases and Risks

- **Exact 4 KiB DELETE boundary, chunked streams, and auth-body ordering:** `bodyLimit` on `app.delete("/api/jobs/:id", ...)` allows bodyless `DELETE` and JSON payloads up to `4096` bytes (`4 KiB`, far above `~50`-byte `{ deleteToken }` requests) to reach `:id` validation (`404`), `repository.get`, JSON parsing (`400`), and `verifyDeleteToken` (`401`/`204`), while rejecting `4097`-byte payloads and `> 4096`-byte streamed bodies without `Content-Length` as `413 file_too_large` before any R2 RPC (since token verification parses the JSON body, `413` intentionally precedes `401`/`404`).
- **POST 413 contract preservation:** Refactoring `payloadTooLargeOnError` preserves `413 file_too_large` on oversized `POST /api/jobs` uploads.
- **Promotion harness scope & lockfile receipt:** Promotion Gates run in a `workerd`-free materialized harness and verify formatting and hermetic manifest logic only, while runtime `%0a`/`%0d%0a`, `413` `DELETE` boundary, and `pnpm audit --prod` checks run in Task 1.1 and CI; `pnpm-lock.yaml` is regenerated via `WP_MCP_UNAVAILABLE=1 vp install`, verified with `pnpm install --frozen-lockfile --lockfile-only`, and receipt-seeded via `wp review seed-receipt --project-root . --target HEAD`.

## Wave 1: 1

<!-- wp-blueprint-wave-v1 {"id":"d48d83f4-aa19-4e31-a3a6-f6b306b3fca4","ref":"1","title":"1"} -->

#### Task 1.1: Upgrade Hono to 4.13.23 and add 4 KiB bodyLimit on DELETE /api/jobs/:id
<!-- wp-blueprint-task-v1 {"id":"437e5871-5984-4b79-a861-06ff928a3bc4","ref":"1.1"} -->

**Status:** done
**Verification:**

```webpresso-evidence-v1
[{"command":"WP_MCP_UNAVAILABLE=1 vp run test","exit_code":0,"kind":"test","result":"pass","ts":"2026-12-01T22:24:41.000Z"},{"command":"WP_MCP_UNAVAILABLE=1 vp exec --filter @edge-matte/worker -- vitest run --config vitest.stryker.config.ts","exit_code":0,"kind":"test","result":"pass","ts":"2026-12-01T22:24:41.000Z"},{"command":"WP_MCP_UNAVAILABLE=1 vp run --filter @edge-matte/e2e e2e:run -- --suite upload-delete-contract","exit_code":0,"kind":"integration","result":"pass","target_files":["apps/workers/package.json","apps/workers/src/adapters/hono/app.ts","apps/workers/test/routes.test.ts","apps/workers/test/security-and-assets.test.ts"],"ts":"2026-12-01T22:24:41.000Z"},{"audit_kind":"architecture-drift","command":"WP_MCP_UNAVAILABLE=1 wp audit architecture-drift --root .","exit_code":0,"kind":"audit","passed":true,"result":"pass","ts":"2026-12-01T22:24:41.000Z"}]
```
**Wave:** 1
**Lane:** security-hardening
**Depends:** None

Write failing regression tests in `apps/workers/test/security-and-assets.test.ts` (`%0a`/`%0d%0a` `SECURITY_HEADERS` coverage) and `apps/workers/test/routes.test.ts` (`4096` allow vs `4097` and un-lengthed stream `DELETE /api/jobs/:id` `413 file_too_large` before R2), upgrade `"hono"` to `"^4.13.23"` in `apps/workers/package.json` with `vp install` lockfile regeneration, enforce method-scoped `DELETE_BODY_LIMIT_BYTES = 4 * 1024` via shared `payloadTooLargeOnError` in `apps/workers/src/adapters/hono/app.ts`, add `.changeset/fix-security-hono-delete-limit.md` (`"edge-matte": patch`), and run full verification + `wp review seed-receipt`.

**Acceptance:**
- [x] Regression tests written and verified first against `503823e`: `apps/workers/test/security-and-assets.test.ts` asserts `/health%0a` and `/api/jobs/job_missing%0d%0a` receive all baseline `SECURITY_HEADERS`, and `apps/workers/test/routes.test.ts` asserts `4096`-byte `DELETE` passes `bodyLimit` while `4097`-byte and chunked `ReadableStream` (`> 4096` bytes without `Content-Length`) `DELETE /api/jobs/:id` requests return `413 file_too_large` with `repository.get` and `objectStore.deleteAll` uncalled, alongside existing `POST /api/jobs` `413 file_too_large` coverage.
- [x] `apps/workers/package.json` specifies `"hono": "^4.13.23"`, `WP_MCP_UNAVAILABLE=1 vp install` regenerates `pnpm-lock.yaml` to `hono@4.13.23`, `pnpm audit --prod` reports `0` `hono` advisories, and `WP_MCP_UNAVAILABLE=1 pnpm install --frozen-lockfile --lockfile-only` exits `0`.
- [x] `apps/workers/src/adapters/hono/app.ts` uses method-scoped `app.delete("/api/jobs/:id", bodyLimit({ maxSize: DELETE_BODY_LIMIT_BYTES, onError: payloadTooLargeOnError }), ...)` sharing `payloadTooLargeOnError` with `POST /api/jobs`, `.changeset/fix-security-hono-delete-limit.md` targets `"edge-matte": patch`, `WP_MCP_UNAVAILABLE=1 wp run changeset:status` + `WP_MCP_UNAVAILABLE=1 wp audit changeset-required --affected --branch` pass, and all verification commands exit `0`: `vp run format:check`, `wp lint --files apps/workers/src/adapters/hono/app.ts apps/workers/test/routes.test.ts apps/workers/test/security-and-assets.test.ts`, `vp run check-types`, `vp run test`, `vp exec --filter @edge-matte/worker -- vitest run --config vitest.stryker.config.ts`, `vp run build`, `vp run --filter @edge-matte/e2e e2e:run -- --suite upload-delete-contract`, `wp audit architecture-drift --root .`, and post-commit `wp review seed-receipt --project-root . --target HEAD`.

## Completion Summary

### Deliverables

Upgraded runtime hono to ^4.13.23 in apps/workers/package.json and regenerated pnpm-lock.yaml via vp install (resolving hono@4.13.23 with 0 runtime hono advisories in pnpm audit --prod).
Enforced method-scoped DELETE_BODY_LIMIT_BYTES = 4 * 1024 on DELETE /api/jobs/:id via shared payloadTooLargeOnError in apps/workers/src/adapters/hono/app.ts, rejecting >4096-byte buffered and streamed requests with 413 file_too_large before R2 lookup.
Added regression tests in apps/workers/test/security-and-assets.test.ts (encoded %0a/%0d%0a line-terminator security headers) and apps/workers/test/routes.test.ts (4096 allow, <4096 stream allow, 4097 and chunked stream 413 with security headers), plus .changeset/fix-security-hono-delete-limit.md.

### Impact

Closed all 14 runtime Hono advisories including wildcard SECURITY_HEADERS bypass on encoded line-terminator paths and eliminated unbounded DELETE /api/jobs/:id JSON body buffering before R2 lookup.

## Trust Dossier

### Readiness Verdict

- promotion-ready: true
- unresolved-count: 0
- verified-at: 2026-12-01T22:23:18.725Z
- trust-gate-version: v1

### Material Claims

| ID | Claim | Evidence |
| --- | --- | --- |
| C1 | `apps/workers/package.json` is the only workspace package declaring `hono` (`"^4.12.27"`, locked to `4.12.33`, no `@hono/*` runtime dependencies), carrying all 14 `hono` advisories in `pnpm audit --prod` including `hono >=4.1.4 <=4.13.15` (`RegExpRouter` skipping wildcard `app.use("*", ...)` middleware on encoded line terminators), patched in `hono >=4.13.16` (`4.13.23` published `2026-11-26`). | repo:apps/workers/package.json |
| C2 | `apps/workers/src/adapters/hono/app.ts` applies `bodyLimit` on `POST /api/jobs` while `DELETE /api/jobs/:id` parses `{ deleteToken }` from `c.req.json()` after `repository.get(id)` with no `bodyLimit` middleware. | repo:apps/workers/src/adapters/hono/app.ts |
| C3 | Promotion Gates execute in a materialized target without `workerd` build output and accept single-file `wp format --check --files` / `wp test --files` commands; `%0a` header coverage, `413` `DELETE` boundary tests, `POST` `413` regression, and `pnpm audit --prod` run in Task 1.1 verification and CI. | repo:apps/e2e/vitest.config.ts |
| C4 | Root `"edge-matte"` versions cleanly via Changesets (`privatePackages.version: true`, ignoring `@edge-matte/*` subpackages) alongside `CHANGELOG.md`. | repo:CHANGELOG.md |

### Material Decisions

| ID | Decision | Chosen option | Rejected alternatives | Rationale |
| --- | --- | --- | --- | --- |
| D1 | Patch runtime Hono advisories and bound DELETE JSON payload buffering pre-R2 | Upgrade `"hono"` to `"^4.13.23"` in `apps/workers/package.json` and regenerate `pnpm-lock.yaml` via `vp install`, add method-scoped `app.delete("/api/jobs/:id", bodyLimit({ maxSize: 4 * 1024, onError: payloadTooLargeOnError }), ...)` sharing `payloadTooLargeOnError` in `apps/workers/src/adapters/hono/app.ts`, and record `"edge-matte": patch` in `.changeset/fix-security-hono-delete-limit.md`. | Pinning transitive pnpm overrides without updating `apps/workers/package.json`, scoping `bodyLimit` with `app.use` (would affect non-DELETE methods), or leaving `DELETE /api/jobs/:id` unguarded against multi-megabyte bodies. | Eliminates the live wildcard security-header middleware bypass on `%0a`/`%0d%0a` paths and 13 other runtime advisories while staying compliant with `pnpm 11` 24h `minimumReleaseAge`, versions cleanly via Changesets, and stops oversized DELETE payloads before buffering or calling R2. |
| D2 | Scope Promotion Gates to workerd-free materialized checks and gate runtime Worker security tests in Task 1.1 and CI | Gate formatting (`app.ts`) and hermetic E2E manifest logic (`e2e-suite-manifest.test.ts`) in the workerd-free Promotion Gates table while routing runtime `%0a` security-header, `DELETE` `413` boundary, `POST` `413` regression, and `pnpm audit --prod` verification to Task 1.1 and CI. | Listing workerd-dependent suites or multi-file package runs in Promotion Gates where the materialized target lacks workerd config and refuses them. | Materialized promotion harnesses carry no workerd build output and admit only single-file `wp format --check --files` or `wp test --files` commands; splitting runtime security verification into Task 1.1 and CI avoids an unrunnable gate without masking runtime coverage. |

### Promotion Gates

| Gate | Command | Expected outcome | Last result |
| --- | --- | --- | --- |
| Worker Hono app formatting | wp format --check --files apps/workers/src/adapters/hono/app.ts | pass | pass at 2026-12-01T22:23:02.911Z [command 4bec9d5d4abb1f0a] |
| Hermetic E2E manifest unit suite | wp test --files apps/e2e/src/e2e-suite-manifest.test.ts | pass | pass at 2026-12-01T22:25:12.916Z [command 4abc3caa723e81c3] |

### Residual Unknowns

None.
