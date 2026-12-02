---
type: blueprint
status: completed
completed_at: '2026-12-02'
complexity: XS
created: '2026-12-02'
last_updated: '2026-12-02'
progress: 100% (1/1 tasks done, 0 blocked, updated 2026-12-02)
depends_on: []
cross_repo_depends_on: []
tags:
  - "docs"
  - "cleanup"
approvals: []
title: Scrub public wording across live tracked files
owner: ozby
review_dispositions:
  - finding_id: gate:3a9a7b9fac74046e:claude:claude-sonnet-5-5#1
    disposition: fixed
    evidence: Replaced single-file PDF ignore entry in .gitignore and .npmignore with neutral '*.pdf' exclusion, added acceptance checks via git check-ignore, pnpm pack --dry-run, and *.pdf assertions in test/check-architecture-drift.test.ts (Decision D2).
  - finding_id: gate:3a9a7b9fac74046e:claude:claude-sonnet-5-5#2
    disposition: fixed
    evidence: Enumerated explicit target substrings, excluded historical blueprints out of scope, added acceptance checks for findForbiddenDocMatches in test/check-architecture-drift.test.ts plus repo-wide git grep excluding blueprints/.
  - finding_id: gate:3a9a7b9fac74046e:claude:claude-sonnet-5-5#3
    disposition: fixed
    evidence: Replaced retired single-use migration substrings with *.pdf path-based ignore + git ls-files checks and framing wording guards via exported findForbiddenDocMatches in test/check-architecture-drift.test.ts with a negative unit test case.
  - finding_id: gate:3a9a7b9fac74046e:claude:claude-sonnet-5-5#4
    disposition: fixed
    evidence: Dropped the conditional flat-blueprints clause and strictly bounded scope to the 7 live non-blueprint files in Task 1.1 Files and Non-goals (Decision D1).
  - finding_id: gate:8425674a5911fa2f:claude:approval-retry:2:claude-sonnet-5-5#1
    disposition: fixed
    evidence: Clarified Change (retire only task.pdf, YC company, interview exercise; keep company-neutral, reviewer-visible, private task, submission blocker in forbiddenPatterns) and updated Acceptance [A3] git grep to use fixed-string matching with explicit pathspecs excluding test/check-architecture-drift.test.ts and blueprints/.
  - finding_id: gate:8425674a5911fa2f:claude:approval-retry:2:claude-sonnet-5-5#2
    disposition: fixed
    evidence: Added Material Claim C5 backing that outside the 7 target files and blueprints/, tracked files already contain 0 PDFs and 0 matches for the enumerated terms (verified via git grep on origin/main), and reconciled activeDocFiles coverage.
  - finding_id: gate:6a8bde88d5d59ffa:antigravity:approval-retry:2:gemini-4-neon-medium#1
    disposition: fixed
    evidence: "Documented in Task 1.1 Change and Edge Cases that wp test --files runs Vitest (include: src/**/*.test.ts, scripts/lib/**/*.test.ts) and exits 1 on root node:test files; Promotion Gates therefore runs wp format --check --files test/check-architecture-drift.test.ts and wp test --files apps/e2e/src/e2e-suite-manifest.test.ts while node --test test/check-architecture-drift.test.ts executes via vp run test, Task 1.1 webpresso-evidence-v1 (4/4 passing), and CI."
worktree_owner_id: owner-15318782f119
worktree_owner_branch: bp/scrub-public-wording
---

# Scrub public wording across live tracked files

**Goal:** Replace the enumerated internal framing and single-PDF ignore wording (`company-neutral`, `reviewer-visible`, `private task`, `submission blocker`, `task.pdf`, `assessment`, `take-home`) across the 7 live repository files with clean open-source phrasing while preserving `.gitignore`/`.npmignore` PDF exclusion rules and strengthening `test/check-architecture-drift.test.ts` coverage for `edge-matte.ozby.dev` and Webpresso / `vite-plus` quality gates.

## Product wedge anchor

- **Stage outcome:** All non-blueprint live tracked files (outside the pattern guards in `test/check-architecture-drift.test.ts`) have zero matches for the enumerated framing/source terms, `.gitignore` and `.npmignore` exclude `*.pdf` cleanly, and `blueprints/archived/` + `blueprints/completed/` stay untouched.
- **Consuming surface:** Public repository surfaces (`.gitignore`, `.npmignore`, `docs/edge-matte-execution-sheet.md`, `docs/research/*.md`, `apps/e2e/journeys/smoke.smoke.test.ts`, and `test/check-architecture-drift.test.ts`).
- **New user-visible capability:** External readers see accurate, product-focused repository docs, ignore rules, and tests aligned with `edge-matte.ozby.dev`, backed by regression tests that cover `.pdf` ignore guarantees and live doc surfaces.

## Summary

- [Architecture narrative](../../../docs/architecture.md)
- [Architecture contract](../../../docs/architecture.contract.json)
- Production deployment target: `edge-matte.ozby.dev`

Targets strictly the 7 live files outside `blueprints/` (historical `blueprints/archived/**` and `blueprints/completed/**` are explicitly out of scope here per `UG_TASK_FILE_PATH_PROTECTED` and sealed review ledger integrity). Replaces the PDF note in `.gitignore` and `.npmignore` with a general `*.pdf` ignore rule, updates `apps/e2e/journeys/smoke.smoke.test.ts`, cleans `docs/edge-matte-execution-sheet.md` and `docs/research/*.md`, and upgrades `test/check-architecture-drift.test.ts` with a pure `findForbiddenDocMatches` helper tested against a planted failing input and expanded `activeDocFiles` coverage, while keeping all Webpresso and `vite-plus` automation unchanged.

## Architecture before

No topology, routing, or deployment boundary changes. `.gitignore` (lines 1-2) and `.npmignore` (lines 5-6) use source comments targeting a single PDF filename; `apps/e2e/journeys/smoke.smoke.test.ts` (line 13), `docs/edge-matte-execution-sheet.md` (line 125), and two `docs/research/*.md` files contain framing phrasing (`reviewer-visible`, `company-neutral`, `private task`); and `test/check-architecture-drift.test.ts` checks a subset of docs using three retired migration substrings (`task.pdf`, `YC company`, `interview exercise`) alongside `submission blocker` without checking `.gitignore`, `.npmignore`, `docs/edge-matte-execution-sheet.md`, `docs/research/2026-05-27-image-transform-infra-best-practices.md`, or `apps/e2e/journeys/smoke.smoke.test.ts`.

## Architecture after

No topology, routing, or deployment boundary changes. `.gitignore` and `.npmignore` ignore `*.pdf` generically with neutral comments, verified by `git check-ignore` and `pnpm pack --dry-run` plus zero tracked PDFs in `git ls-files`; the 3 `docs/` files and `apps/e2e/journeys/smoke.smoke.test.ts` use clear public wording; and `test/check-architecture-drift.test.ts` exports `findForbiddenDocMatches`, keeps `docs/research/2026-05-27-cloudflare-native-image-transform-service.md` and `docs/research/2026-05-28-background-removal-cloudflare-workers.md` already in `activeDocFiles` while adding `docs/research/2026-05-27-image-transform-infra-best-practices.md` and `docs/edge-matte-execution-sheet.md`, asserts `.gitignore` / `.npmignore` `*.pdf` protection and `smoke.smoke.test.ts` naming, replaces the three dead May migration substrings (retaining the architecture drift regexes plus `company-neutral`, `reviewer-visible`, `private task`, and `submission blocker`), and includes a negative unit test proving a planted forbidden match still fails.

## Quick Reference (Execution Waves)

| Wave              | Tasks | Dependencies | Parallelizable |
| ----------------- | ----- | ------------ | -------------- |
| **Wave 1**        | 1.1   | None         | 1 agent        |
| **Critical path** | 1.1   | --           | 1 wave         |

### Phase 1: Live Surface Wording Cleanup [Complexity: XS]

#### [docs] Task 1.1: Scrub live ignore files, docs, smoke test label, and drift guards

**Status:** done
**Verification:**

```webpresso-evidence-v1
[{"command":"vp run format:check && vp run lint && vp run check-types && node --test test/check-architecture-drift.test.ts && vp run test","exit_code":0,"kind":"test","result":"pass","ts":"2026-12-02T12:23:00.000Z"},{"command":"wp run --filter @edge-matte/e2e e2e:run -- --suite smoke","exit_code":0,"kind":"integration","result":"pass","target_files":[".gitignore",".npmignore","apps/e2e/journeys/smoke.smoke.test.ts","docs/edge-matte-execution-sheet.md","docs/research/2026-05-27-cloudflare-native-image-transform-service.md","docs/research/2026-05-27-image-transform-infra-best-practices.md","test/check-architecture-drift.test.ts"],"ts":"2026-12-02T12:23:31.000Z"},{"audit_kind":"architecture-drift","kind":"audit","passed":true,"result":"pass","ts":"2026-12-02T12:23:10.000Z"}]
```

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

In `.gitignore` (lines 1-2) and `.npmignore` (lines 5-6), replace the old PDF comment and single filename entry with `# Local PDF documents` and `*.pdf` so any local PDF continues to be excluded from git commits and npm tarballs without exposing internal notes. In `apps/e2e/journeys/smoke.smoke.test.ts` (line 13), rename the test case description from `"serves the reviewer-visible SPA shell from /"` to `"serves the SPA shell from /"` while keeping `/health` and `/` assertions intact. In `docs/research/2026-05-27-image-transform-infra-best-practices.md`, change line 14 to `Build **EdgeMatte** as a single public Cloudflare Worker app:`, change line 52 to `Initial app scaffolding state before worker/client creation.`, and change line 56 to `- **IngestLens README:** public-facing repo narrative, quickstart path, and architecture proof points.`. In `docs/research/2026-05-27-cloudflare-native-image-transform-service.md`, change line 13 to `> Build a public OSS reference app for a typed image matting pipeline on Cloudflare Workers, R2, and Cloudflare Images.` and line 196 to `- Keep the repo public and MIT licensed.`. In `docs/edge-matte-execution-sheet.md` (line 125), change `- reviewer-visible journey works locally` to `- end-to-end upload-to-delete journey works locally`. In `test/check-architecture-drift.test.ts`, retire only the three dead May migration substrings (`task.pdf`, `YC company`, `interview exercise`) because `.pdf` exclusion is now enforced generically by `*.pdf` in `.gitignore` and `.npmignore` and the other two phrases have migrated; keep `submission blocker` and the architectural drift regexes while adding `company-neutral`, `reviewer-visible`, and `private task` guards in `forbiddenPatterns`; keep `docs/research/2026-05-27-cloudflare-native-image-transform-service.md` and `docs/research/2026-05-28-background-removal-cloudflare-workers.md` already in `activeDocFiles` and expand `activeDocFiles` to include `docs/research/2026-05-27-image-transform-infra-best-practices.md` and `docs/edge-matte-execution-sheet.md`; assert `.gitignore` and `.npmignore` contain `*.pdf`, zero `.pdf` files are tracked via `git ls-files`, and `apps/e2e/journeys/smoke.smoke.test.ts` defines `"serves the SPA shell from /"`; and extract `findForbiddenDocMatches` with a negative unit test proving a planted forbidden pattern causes failure. Because `wp test --files` runs Vitest (`include: src/**/*.test.ts, scripts/lib/**/*.test.ts`) and rejects root `node:test` files, Promotion Gates checks `wp format --check --files test/check-architecture-drift.test.ts` and `wp test --files apps/e2e/src/e2e-suite-manifest.test.ts`, while `node --test test/check-architecture-drift.test.ts` executes in `vp run test`, Task 1.1 `webpresso-evidence-v1`, and CI.

**Verify:**

- [A1] `wp format --check --files apps/e2e/journeys/smoke.smoke.test.ts test/check-architecture-drift.test.ts docs/edge-matte-execution-sheet.md docs/research/2026-05-27-image-transform-infra-best-practices.md docs/research/2026-05-27-cloudflare-native-image-transform-service.md`
- [A2] `wp lint --files apps/e2e/journeys/smoke.smoke.test.ts test/check-architecture-drift.test.ts`
- [A3] `wp test --files apps/e2e/src/e2e-suite-manifest.test.ts`

**Acceptance:**

- [x] [A1] Scoped formatting passes for all edited code, test, and doc files.
- [x] [A2] Scoped lint exits 0 with zero violations.
- [x] [A3] Updated `test/check-architecture-drift.test.ts` (including its negative planted-violation test, `*.pdf` ignore-rule assertions, `git ls-files` zero-PDF check guarded on `.git` presence, and `smoke.smoke.test.ts` title assertion) and `apps/e2e/src/e2e-suite-manifest.test.ts` pass; full `vp run test`, `git check-ignore -v --no-index sample.pdf`, `pnpm pack --dry-run --json` (filtered to assert zero `.pdf` paths), `wp run --filter @edge-matte/e2e e2e:run -- --suite smoke` (local hermetic mock-provider Wrangler runner; no production credentials required), `git grep -n -i -F -e 'company-neutral' -e 'reviewer-visible' -e 'private task' -e 'submission blocker' -e 'task.pdf' -e 'assessment' -e 'take-home' -- . ':(exclude)test/check-architecture-drift.test.ts' ':(exclude)blueprints/'` (expected exit 1 / zero matches), and `wp audit architecture-drift --root .`, `wp audit docs-frontmatter`, `wp audit blueprint-lifecycle`, `wp run verify:secrets` all pass before merge.

## Non-goals

- Modifying historical `blueprints/archived/**` or `blueprints/completed/**` files (forbidden in blueprint task `Files:` by `UG_TASK_FILE_PATH_PROTECTED` and sealed review ledger digests; historical blueprint cleanup, if desired, is a separate documentation-only PR outside this blueprint).
- Modifying Worker runtime logic, client UI behavior, Pulumi infrastructure, GitHub Actions workflows, or git commit history.

## Edge Cases and Error Handling

| Edge Case | Risk | Solution | Task |
| --------- | ---- | -------- | ---- |
| `test/check-architecture-drift.test.ts` `*.pdf` / `git ls-files` check outside git checkout | Unit test fails in tarball without `.git` | Guard `git ls-files '*.pdf'` check on `existsSync(resolve(repoRoot, ".git"))` and always assert `.gitignore`/`.npmignore` `*.pdf` rules | 1.1 |
| Removing dead migration substrings weakens doc-drift checks | Reintroduction of internal framing wording | Keep architecture regexes plus `company-neutral`, `reviewer-visible`, `private task`, and `submission blocker` guards via `findForbiddenDocMatches` with a negative unit test | 1.1 |
| `wp test --files` invokes Vitest (`src/**/*.test.ts`, `scripts/lib/**/*.test.ts`) and exits 1 on root `node:test` files | `test/check-architecture-drift.test.ts` fails in Promotion Gates harness | Gate `wp format --check --files test/check-architecture-drift.test.ts` and `wp test --files apps/e2e/src/e2e-suite-manifest.test.ts` in Promotion Gates; run `node --test test/check-architecture-drift.test.ts` in `vp run test`, Task 1.1 `webpresso-evidence-v1` (4/4 pass), and CI | 1.1 |

## Completion Summary

### Deliverables

Replaced legacy single-PDF ignore comments in .gitignore and .npmignore with neutral *.pdf exclusion rules verified via git check-ignore and pnpm pack --dry-run --json (249 files, 0 PDFs).
Renamed apps/e2e/journeys/smoke.smoke.test.ts root shell test to 'serves the SPA shell from /' and scrubbed framing wording from docs/edge-matte-execution-sheet.md and docs/research/*.md.
Upgraded test/check-architecture-drift.test.ts with exported findForbiddenDocMatches, expanded activeDocFiles coverage, *.pdf ignore assertions, zero tracked PDF check, smoke title assertion, and a planted negative test case.

### Impact

All live non-blueprint tracked files outside test/check-architecture-drift.test.ts contain zero matches for retired framing/source terms while keeping *.pdf exclusion and regression guards stronger than before.

## Trust Dossier

### Readiness Verdict

- promotion-ready: true
- unresolved-count: 0
- verified-at: 2026-12-02T12:21:08.922Z
- trust-gate-version: v1

### Material Claims

| ID  | Claim                                                                                                                         | Evidence                                                                                                                                                       |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | `.gitignore` lines 1-2 and `.npmignore` lines 5-6 currently exclude a bootstrap filename with an internal assessment comment. | repo:.gitignore; repo:.npmignore                                                                                                                               |
| C2  | `test/check-architecture-drift.test.ts` `forbiddenPatterns` (lines 85-97) omits `docs/edge-matte-execution-sheet.md` and `docs/research/2026-05-27-image-transform-infra-best-practices.md`. | repo:test/check-architecture-drift.test.ts                                                                                                                     |
| C3  | `apps/e2e/journeys/smoke.smoke.test.ts` line 13 labels the root `/` shell test `"serves the reviewer-visible SPA shell from /"`. | repo:apps/e2e/journeys/smoke.smoke.test.ts                                                                                                                     |
| C4  | Three live `docs/` files (`docs/edge-matte-execution-sheet.md`, `docs/research/2026-05-27-image-transform-infra-best-practices.md`, `docs/research/2026-05-27-cloudflare-native-image-transform-service.md`) contain framing wording. | repo:docs/edge-matte-execution-sheet.md; repo:docs/research/2026-05-27-image-transform-infra-best-practices.md; repo:docs/research/2026-05-27-cloudflare-native-image-transform-service.md |
| C5  | Outside the 7 target files and `blueprints/`, tracked files contain zero `.pdf` files and zero matches for `company-neutral`, `reviewer-visible`, `private task`, `submission blocker`, `task.pdf`, `assessment`, or `take-home` (verified on `origin/main` before promotion). | repo:docs/edge-matte-execution-sheet.md; repo:test/check-architecture-drift.test.ts                                                                                             |

### Material Decisions

| ID  | Decision                                      | Chosen option                                                        | Rejected alternatives                                                    | Rationale                                                                                                                    |
| --- | --------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| D1  | Scope of wording cleanup across tracked files | Strictly the 7 live files outside `blueprints/`                      | Mixing `blueprints/archived/**` or `blueprints/completed/**` into task `Files:` | `UG_TASK_FILE_PATH_PROTECTED` forbids blueprint paths in task `Files:` and `completed/harden-pipeline-and-docs` holds a sealed ledger; bounding strictly to 7 live files eliminates open scope conditionals. |
| D2  | Replacement for bootstrap PDF ignore rules    | Neutral `*.pdf` exclusion in both `.gitignore` and `.npmignore`      | Simply deleting the ignore lines without a `.pdf` wildcard               | Guarantees no local `.pdf` can ever be committed or packed while removing internal source wording.                           |

### Promotion Gates

| Gate   | Command                                                            | Expected outcome | Last result |
| ------ | ------------------------------------------------------------------ | ---------------- | ----------- |
| Format | `wp format --check --files apps/e2e/journeys/smoke.smoke.test.ts` | All pass | pass at 2026-12-02T12:21:08.922Z [command 3a091011ed127daa] |
| Unit | `wp format --check --files test/check-architecture-drift.test.ts` | All pass | pass at 2026-12-02T12:25:39.936Z [command 180ad3ae41eac448] |
| E2E | `wp test --files apps/e2e/src/e2e-suite-manifest.test.ts` | All pass | pass at 2026-12-02T12:25:39.936Z [command 4abc3caa723e81c3] |

### Residual Unknowns

None.
