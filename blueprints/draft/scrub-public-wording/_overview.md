---
type: blueprint
status: draft
complexity: XS
created: '2026-12-02'
last_updated: '2026-12-02'
progress: 0% (drafted)
depends_on: []
cross_repo_depends_on: []
tags:
  - "docs"
  - "cleanup"
approvals: []
title: Scrub public wording across tracked files
owner: ozby
---

# Scrub public wording across tracked files

**Goal:** Remove internal bootstrap, source-brief, and review-framing wording from tracked files while keeping `edge-matte.ozby.dev` contracts, tests, and Webpresso / vite-plus quality gates green.

## Product wedge anchor

- **Stage outcome:** Tracked files present EdgeMatte cleanly as an open-source Cloudflare Worker app with zero stray bootstrap or internal review phrasing.
- **Consuming surface:** Public repository surfaces (`.gitignore`, `.npmignore`, `docs/`, `apps/e2e/journeys/smoke.smoke.test.ts`, `test/check-architecture-drift.test.ts`, and `blueprints/`).
- **New user-visible capability:** External readers see accurate, product-focused repository docs and tests aligned with `edge-matte.ozby.dev`.

## Summary

- [Architecture narrative](../../../docs/architecture.md)
- [Architecture contract](../../../docs/architecture.contract.json)
- Production deployment target: `edge-matte.ozby.dev`

Scrubs stray bootstrap, source-brief, and review-framing phrasing across the live files (`.gitignore`, `.npmignore`, `test/check-architecture-drift.test.ts`, `apps/e2e/journeys/smoke.smoke.test.ts`, `docs/research/*.md`, `docs/edge-matte-execution-sheet.md`) and unsealed legacy flat blueprints if lifecycle checks allow (leaving the sealed `blueprints/completed/harden-pipeline-and-docs/` directory untouched), without altering runtime code or Webpresso / vite-plus automation.

## Architecture before

No topology, routing, or deployment boundary changes. Selected ignore files, test descriptions, research notes, and historical blueprints still contain early bootstrap and framing language.

## Architecture after

No topology, routing, or deployment boundary changes. All tracked repository files use clear open-source EdgeMatte wording while preserving existing Webpresso and vite-plus verification contracts.

## Quick Reference (Execution Waves)

| Wave              | Tasks | Dependencies | Parallelizable |
| ----------------- | ----- | ------------ | -------------- |
| **Wave 1**        | 1.1   | None         | 1 agent        |
| **Critical path** | 1.1   | --           | 1 wave         |

### Phase 1: Wording Cleanup [Complexity: XS]

#### [docs] Task 1.1: Scrub stray wording across ignore files, tests, and docs

**Status:** todo

**Depends:** None

**Files:**

- Modify: `.gitignore`
- Modify: `.npmignore`
- Modify: `test/check-architecture-drift.test.ts`
- Modify: `apps/e2e/journeys/smoke.smoke.test.ts`
- Modify: `docs/research/2026-05-27-image-transform-infra-best-practices.md`
- Modify: `docs/research/2026-05-27-cloudflare-native-image-transform-service.md`
- Modify: `docs/edge-matte-execution-sheet.md`

**Change:**

Remove the local bootstrap ignore block from `.gitignore` and `.npmignore`, remove the redundant bootstrap substring regexes from `test/check-architecture-drift.test.ts` while keeping the legitimate architecture-drift assertions, rename the shell smoke test description in `apps/e2e/journeys/smoke.smoke.test.ts`, and reword the remaining bootstrap and review-framing sentences across `docs/`.

**Verify:**

- [A1] `wp format --check --files apps/e2e/journeys/smoke.smoke.test.ts test/check-architecture-drift.test.ts docs/edge-matte-execution-sheet.md docs/research/2026-05-27-image-transform-infra-best-practices.md docs/research/2026-05-27-cloudflare-native-image-transform-service.md`
- [A2] `wp lint --files apps/e2e/journeys/smoke.smoke.test.ts test/check-architecture-drift.test.ts`
- [A3] `wp test --files apps/e2e/src/e2e-suite-manifest.test.ts`

**Acceptance:**

- [ ] [A1] Scoped formatting passes for edited code, test, and doc files.
- [ ] [A2] Scoped lint exits 0 with zero violations.
- [ ] [A3] Existing E2E manifest suite passes alongside full test/audit runs (`vp run test`, `wp audit architecture-drift --root .`, `wp audit docs-frontmatter`, `wp audit blueprint-lifecycle`, `wp run verify:secrets`).

## Non-goals

- Modifying Worker runtime logic, client UI behavior, Pulumi infrastructure, GitHub Actions workflows, or git commit history.

## Edge Cases and Error Handling

| Edge Case | Risk | Solution | Task |
| --------- | ---- | -------- | ---- |
| Architecture-drift or scaffold tests expect preserved doc phrases | Test failure after doc wording edit | Retain all legitimate assertions in `test/check-architecture-drift.test.ts` and run full `vp run test` | 1.1 |
| Completed blueprint review artifacts vs `_overview.md` edits | Lifecycle audit mismatch | Validate with `wp audit blueprint-lifecycle` after edits and inspect diffs before committing | 1.1 |

## Trust Dossier

### Readiness Verdict

- promotion-ready: true
- unresolved-count: 0
- verified-at: 2026-12-02T10:12:00.000Z
- trust-gate-version: v1

### Material Claims

| ID  | Claim                                                                                                          | Evidence                                                      |
| --- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| C1  | `.gitignore` lines 1-2 and `.npmignore` lines 5-6 exclude local bootstrap PDF notes independently of runtime.  | repo:.gitignore; repo:.npmignore                              |
| C2  | `test/check-architecture-drift.test.ts` `forbiddenPatterns` mixes architecture checks with retired substrings. | repo:test/check-architecture-drift.test.ts                    |
| C3  | `apps/e2e/journeys/smoke.smoke.test.ts` line 13 labels the root `/` shell test with framing wording.           | repo:apps/e2e/journeys/smoke.smoke.test.ts                    |
| C4  | Three files in `docs/` contain the remaining bootstrap and framing wording hits on live surfaces.                | repo:docs/edge-matte-execution-sheet.md; repo:docs/research/2026-05-27-image-transform-infra-best-practices.md |

### Material Decisions

| ID  | Decision                                        | Chosen option                                                   | Rejected alternatives                                           | Rationale                                                                                   |
| --- | ----------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------- |
| D1  | Scope of wording cleanup across tracked files   | Clean all 7 live surfaces (plus unsealed legacy flat blueprints if `wp audit blueprint-lifecycle` permits) | Rewriting git history or modifying sealed v2 blueprint review ledgers | Cleans external-facing files safely while preserving sealed review ledgers and commit history. |

### Promotion Gates

| Gate   | Command                                                                                 | Expected outcome | Last result |
| ------ | --------------------------------------------------------------------------------------- | ---------------- | ----------- |
| Format | `wp format --check --files apps/e2e/journeys/smoke.smoke.test.ts`                       | All pass         | pass        |
| Unit   | `wp test --files apps/e2e/src/e2e-suite-manifest.test.ts`                               | All pass         | pass        |

### Residual Unknowns

None.
