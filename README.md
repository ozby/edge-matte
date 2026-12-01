# EdgeMatte

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![CI](https://img.shields.io/github/actions/workflow/status/ozby/edge-matte/ci.yml?branch=main&label=CI)](https://github.com/ozby/edge-matte/actions/workflows/ci.yml)

## Deployment lanes

- `main` deploys the shared preview lane: `https://preview-main.edge-matte.ozby.dev`.
- PRs deploy ephemeral `https://preview-pr-<n>.edge-matte.ozby.dev` lanes and clean up on PR close.
- Production (`https://edge-matte.ozby.dev`) is release-gated: use the production deploy workflow with matching `version_pr` metadata and a semantic `releaseVersion`; ordinary `main` pushes do not deploy production.
- Architecture source: [`docs/architecture.md`](docs/architecture.md) and machine contract [`docs/architecture.contract.json`](docs/architecture.contract.json).

## What it is

EdgeMatte is a Cloudflare-native TypeScript reference app that takes one uploaded image, removes its background at the edge, flips it horizontally, hosts the result in R2, and lets you delete every artifact with a capability token.

## Why use it

- **Complete vertical slice** — upload → validate → segment → matte-clean → flip → R2 host → capability delete with lifecycle expiration and deploy gates.
- **Cloudflare-native, zero external API keys** — background removal and horizontal flip both run through the Workers Images binding (`segment: "foreground"` BiRefNet + `flip: "h"`).
- **Hexagonal, swap-friendly core** — a pure `processImageJob` pipeline with dependency-injected adapters, so the core processing logic has zero Cloudflare or Node runtime imports.

Live demo: **[edge-matte.ozby.dev](https://edge-matte.ozby.dev)** (see [`docs/release.md`](./docs/release.md#cloudflare-access-private-beta-contract) for Access and Turnstile runtime controls).

## Quick start

Requires Node `>=24` with global `wp` (Webpresso CLI) plus `vp` (`vite-plus`) on `PATH`. The workspace installs `@webpresso/app-config` locally while keeping `wp` as the shared global CLI:

```bash
# Install workspace deps from the frozen lockfile and scaffold local hooks
vp install --frozen-lockfile
wp setup

# Run the no-setup mock pipeline (no Cloudflare account or secrets needed)
wp run --filter @edge-matte/worker dev:mock
# → wrangler dev boots with E2E_MOCK_PIPELINE:1 and prints a local URL;
#   the full upload → process → host → delete flow works end to end

# Run unit + integration + contract suites across all packages
vp run test

# Run the hermetic smoke e2e suite
wp run e2e -- --suite smoke

# Run the HTTP contract e2e suite
wp run e2e -- --suite upload-delete-contract
```

If hooks or generated runtime surfaces drift later, repair them with `wp setup`.

The mock pipeline path needs no Cloudflare account, secrets, or network. (`dev:mock` is `wrangler dev --var E2E_MOCK_PIPELINE:1`; the shell-only `E2E_MOCK_PIPELINE=1` form does not propagate to Workers `env`.)

## Features

| Feature                                                                                                                                                                                                          | Proof                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cloudflare-native background removal via Workers Images binding (`segment: "foreground"`, BiRefNet, `2048px` `scale-down`), no external API key                                                                  | [`apps/workers/src/adapters/cloudflare/cf-image-segment-provider.ts`](./apps/workers/src/adapters/cloudflare/cf-image-segment-provider.ts), [test](./apps/workers/test/cf-image-segment-provider.test.ts)                                            |
| Pure hexagonal pipeline: exact MIME/magic-byte validation → two-write metadata persistence → bg-removal → flip → R2 store                                                                                        | [`apps/workers/src/core/process-image-job.ts`](./apps/workers/src/core/process-image-job.ts), [test](./apps/workers/test/process-image-job.test.ts)                                                                                                  |
| Edge horizontal flip via the Workers Images binding (`flip: "h"`)                                                                                                                                                | [`apps/workers/src/adapters/cloudflare/images-transformer.ts`](./apps/workers/src/adapters/cloudflare/images-transformer.ts)                                                                                                                         |
| Capability-token delete: constant-time SHA-256 `deleteToken` verification; only the hash persists                                                                                                                | [`apps/workers/src/core/image-job.ts`](./apps/workers/src/core/image-job.ts)                                                                                                                                                                         |
| Result/share URL contract with shared error envelopes (`POST /api/jobs`, `GET /api/jobs/:id`, `GET /r/:id`, `GET /i/:id`, `GET /i/:id/original`, `DELETE /api/jobs/:id`, `GET /health`)                          | [`apps/workers/src/adapters/hono/app.ts`](./apps/workers/src/adapters/hono/app.ts), [routes test](./apps/workers/test/routes.test.ts)                                                                                                                |
| R2-backed storage for both image bytes and job metadata                                                                                                                                                          | [`r2-image-object-store.ts`](./apps/workers/src/adapters/cloudflare/r2-image-object-store.ts), [`r2-job-repository.ts`](./apps/workers/src/adapters/cloudflare/r2-job-repository.ts)                                                                 |
| Bounded PNG matte edge-cleanup post-processing (33-byte `IHDR` subset preflight + capped deflate stream within the 128 MB Worker isolate limit)                                                                  | [`apps/workers/src/adapters/cloudflare/png-matte-edge-cleaner.ts`](./apps/workers/src/adapters/cloudflare/png-matte-edge-cleaner.ts), [test](./apps/workers/test/png-matte-edge-cleaner.test.ts)                                                     |
| Framework-free 10-phase client UI state machine                                                                                                                                                                  | [`apps/client/src/state.ts`](./apps/client/src/state.ts), [test](./apps/client/test/state.test.ts)                                                                                                                                                   |
| Turnstile upload abuse guard + uniform CSP/security headers on Worker and static assets                                                                                                                          | [abuse-guard test](./apps/workers/test/abuse-guard.test.ts), [security test](./apps/workers/test/security-and-assets.test.ts)                                                                                                                        |
| Hermetic + production e2e suites (`smoke`, `upload-delete`, `upload-delete-contract`, `production-smoke`, `production-journey`)                                                                                  | [`apps/e2e/src/e2e-suite-manifest.ts`](./apps/e2e/src/e2e-suite-manifest.ts), [`apps/e2e/src/cli/run-e2e.ts`](./apps/e2e/src/cli/run-e2e.ts)                                                                                                         |
| Cloudflare Access private-beta service-token contract                                                                                                                                                            | [`apps/e2e/src/journeys/access.test.ts`](./apps/e2e/src/journeys/access.test.ts), [`docs/release.md`](./docs/release.md)                                                                                                                             |
| Canonical PR check contract — `wp-check`, `e2e`, `architecture-drift` — plus custom-domain previews (`preview-main.edge-matte.ozby.dev`, `preview-pr-<n>.edge-matte.ozby.dev`) and release-gated production lane | [`ci.yml`](./.github/workflows/ci.yml), [`architecture-drift.yml`](./.github/workflows/architecture-drift.yml), [`deploy-preview.yml`](./.github/workflows/deploy-preview.yml), [`deploy-production.yml`](./.github/workflows/deploy-production.yml) |
| Machine-checkable architecture drift contract via `wp audit architecture-drift`                                                                                                                                  | [`docs/architecture.contract.json`](./docs/architecture.contract.json), [`docs/architecture.md`](./docs/architecture.md)                                                                                                                             |
| Pulumi-managed Cloudflare R2 + lifecycle rules with a Wrangler Worker deploy split                                                                                                                               | [`infra/src/deploy/deploy-production.ts`](./infra/src/deploy/deploy-production.ts), [`infra/src/deploy/verify-deploy-contract.ts`](./infra/src/deploy/verify-deploy-contract.ts), [`docs/release.md`](./docs/release.md)                             |

## Architecture

```mermaid
flowchart LR
    DOMAIN[edge-matte.ozby.dev] --> WORKER[Cloudflare Worker / Hono]
    WORKER --> CORE[Pure processImageJob core]
    CORE --> BG[BackgroundRemovalProvider]
    CORE --> IMG[ImageTransformer]
    CORE --> META[(R2 job metadata)]
    CORE --> BLOBS[(R2 image objects)]
```

Hono routes inside one Worker; the pure core is dependency-injected with the Workers Images foreground-segmentation provider, the Workers Images horizontal flip, and R2 storage. Tests swap those ports for in-memory mocks. Full source-of-truth diagrams live in [`docs/architecture.md`](./docs/architecture.md).

## Verify

**Fast contributor check** — hermetic, no secrets, no network:

```bash
vp install --frozen-lockfile
vp run lint
vp run check-types
vp run test
wp run e2e -- --suite smoke
```

**Full maintainer check (maintainer only)** — includes mutation testing, the architecture-drift gate, and production e2e against the deployed URL:

```bash
wp run qa                               # wp lint + typecheck + vitest + mutation + playwright e2e
wp audit architecture-drift --root .
E2E_RUN_PRODUCTION=1 wp run e2e -- --suite production-smoke
E2E_RUN_PRODUCTION=1 wp run e2e -- --suite production-journey
```

`production-journey` is the only suite that proves the live background-removal + flip transform; the hermetic suites prove plumbing, the API contract, and the browser UI.

PRs are gated by the canonical checks:

- `wp-check`
- `e2e`
- `architecture-drift`

## Contribute / Security / License

- [`CONTRIBUTING.md`](./CONTRIBUTING.md) — setup, verify commands, commit/PR conventions.
- [`SECURITY.md`](./SECURITY.md) — how to report a vulnerability privately.
- [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md) — Contributor Covenant.
- [`LICENSE`](./LICENSE) — MIT.
- [`VISION.md`](./VISION.md) — product north star and scope boundaries.
