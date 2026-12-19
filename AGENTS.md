<!-- >>> managed by webpresso (operating-contract) -->

# Operating Contract

## Setup after clone

```bash
vp install && wp run setup:agent
```

Run it in every fresh worktree before the first commit; `wp worktree new` hydrates deps itself.

The Webpresso catalog is the source of truth for generated agent surfaces; `wp`
owns the end-user command surface.

- Host CLIs (`codex`, `claude`, `opencode`, `agy`) live on `PATH`; add-on: `wp install oh-my opencode` (`openagent`); WP scopes use `wp update`.
- `wp setup` repairs the managed `.gitignore` block for regenerated surfaces.
- Keep `@webpresso/app-config` as the only local Webpresso config package.
- `.agent/rules/` is authoritative policy: read the rule matching your task.
- Track instruction sources; ignore other generated/runtime surfaces (`.agents/`, `.antigravity/`, `.codex/`, `.gemini/`, `.opencode/`).
- Keep the generated default `AGENTS.md` under 8 KB.

Codex routing instruction surface:
<wp_instruction_surface host="codex" artifact="AGENTS.md" source="wp_routing">
<host_contract>
<native_tool_families>blueprint, quality, pr-workflow, review, session-memory, tool-discovery, worktree, ultragoal</native_tool_families>
<cli_discovery>Core stays in MCP; CLI ops (qa, e2e, rust-check, bench, ultragoal, conversation, agent, coordinator, release-progress, release-readiness, session, delivery, sandbox, gain) run via wp cmd [--json]. Discover: wp help --json or tool_surface(surface='cli', query='...').</cli_discovery>
<stdout_noop>No-op hooks write {} on stdout; durable guidance belongs in AGENTS.md.</stdout_noop>
<lifecycle_notes>
<note>Codex reads repository instruction files for durable guidance.</note>
<note>Unsupported managed lifecycle names are documented in the host capability matrix, not emulated here.</note>
</lifecycle_notes>
<public_support>Public support: first-class Codex instruction artifact.</public_support>
</host_contract>
</wp_instruction_surface>

## Plan

Use blueprints for non-trivial work. Keep specs, tasks, dependencies, checks,
and acceptance criteria current in the local SQLite blueprint store synced via
Platform (`blueprint_save`, `blueprint_transition`, `blueprint_sync`,
or `wp blueprint`). Link PRs with a `Blueprint: <slug>` trailer.

For non-trivial changes, create and start a blueprint before edits. Never edit
`main`. Non-`*.md` PRs need one unless `Blueprint-exempt: <reason>` or Dependabot-only.

Use `wp ultragoal` and `wp worktree`; never use a repo-local launcher as the normal command surface.

Catalog-owned surfaces:

- `.agent/commands/` — slash-command sources
- `.agent/skills/` — generated/projected skills; edit the catalog, not generated copies

## Implement

- Command routing is `wp`, then `vp`, then `bun`; use each only when the prior facade has no equivalent.
- Prefer repo scripts/wrappers over ad-hoc commands.
- Repo hook/tool denial: switch to the named facade/lifecycle; do not retry raw.
- Reuse nearby patterns; apply DRY, SOLID, YAGNI, and KISS.
- No hardcoded relative paths in executable code or config; derive from an explicit absolute anchor.
- Prefer the exact native MCP route when one exists; otherwise use the matching
  `wp` command.
- Legacy-removal work deletes obsolete implementation, prose, fixtures, and
  assertions. Update positive authority and expected-output contracts; do not
  add negative tests or permanent audits for newly added behavior or retired
  tokens. Prefer net deletion across affected implementation, test, and
  instruction files.

Hook invariant: global hooks use the canonical contract; skill hooks never enter
host settings. Bound hot paths; never raise timeouts or hide work asynchronously.

## Verify

Run bounded affected typecheck, lint, format, tests, policy and blueprint checks. Delegate full checks to verified CI; run `wp sync --check` after catalog edits. Fix blockers.

## Communicate

Explain rationale, tradeoffs, and verification. Commit, push and open PRs without asking (`land-policy` § Ship finished work); if a merge queue/bot is configured (Mergify, GitHub, Graphite, Aviator, Trunk, Kodiak, bors), enqueue via its label/command rather than direct merge or auto-merge. Prefill model disclosure, `Review artifact/verdict`, and `wp session-info`, or `Review-skip: SKIP <specific reason>` / `Session-skip: SKIP <reason>`.

<!-- <<< managed by webpresso (operating-contract) -->

<!-- >>> user-owned (repo-customizations) -->

## Repo-specific customizations

The following repo-specific architecture and quality contract was preserved from
this repository's pre-generated AGENTS.md. Content inside this block is preserved
verbatim across `wp sync` runs.

## Edge-matte architecture contract

### Command routing (hard rule)

Prefer `wp`, then `vp`, then `pnpm`. Use `vp` only when `wp` has no
equivalent, and raw `pnpm` only when neither facade can perform the operation.
All documentation, instructions, scripts, and workflow examples must follow
this hierarchy without exception.

# Operating Contract

This repo treats architecture as a **living contract**, not a one-off design
artifact.

## Architecture source of truth

Authoritative order for architecture decisions:

1. `docs/architecture.md`
2. `docs/architecture.contract.json`
3. active blueprints in the platform blueprint store
4. supporting research under `docs/research/`

If these disagree, update them in the same change.

## Required blueprint linkage

Every active blueprint must:

- link `docs/architecture.md`
- link `docs/architecture.contract.json`
- stay consistent with the current deployment target: `edge-matte.ozby.dev`

If a blueprint changes runtime topology, ports/adapters, deployment shape,
storage boundaries, queue strategy, state machine, or public contract, it must
contain these sections:

- `## Architecture before`
- `## Architecture after`

Do not mark architecture-changing work ready without both sections.

## Architecture drift enforcement

Before claiming completion on architecture, blueprint, deployment, or boundary
changes:

```bash
wp audit architecture-drift --root .
```

## DRY / SOLID / KISS

- Keep one pure pipeline core.
- Add ports only at real side-effect boundaries.
- Reuse Webpresso quality rails instead of bespoke wrappers.
- Prefer deleting duplication over adding abstraction.
- Never use hardcoded relative filesystem paths in executable code or config.
  Use absolute paths derived from an explicit anchor (repo root finder, package
  root finder, or runtime-provided absolute base path).

## Quality surface

Use the Webpresso app (`wp`) for tests, formatting, linting, and QA when the app is
scaffolded:

- `vp` for package scripts
- `wp` for setup/audits
- `wp_*` MCP tools first when available; otherwise use the canonical `wp` / `vp` surface

Do not invent parallel local QA workflows when `wp` already owns the lane.

## Secret-handling policy

- Never create or persist files like `.dev.vars` / `.dev.vars.example` or
  `.env` / `.env.*` (except `.env.example`); keep secrets only in platform
  secret stores and documented secret management paths.
- Do not write provider keys, tokens, or credentials to disk.
- Webpresso tooling (`wp`, `vp`, `wp audit`) is expected on `PATH` via a
  global install — not as a repo-local npm dependency.

Enforced checks:

- Pre-commit runs `wp audit secrets-policy`, `wp audit absolute-path-policy --root .`,
  `wp audit secrets-config`, and `wp audit secret-provider-quarantine`
  via `.husky/pre-commit`.
- `wp run verify:secrets` runs the policy verifier and committed secrets metadata validation.
- Agents should prefer the shared `wp_audit(kind=absolute-path-policy)` / `wp audit absolute-path-policy --root .` surface.
- `verify:paths` remains a package-script wrapper, but agents should prefer `wp_audit(kind=absolute-path-policy)` / `wp audit absolute-path-policy --root .` directly.
- `wp run audit:secret-provider-quarantine` enforces provider-neutral secret execution.

<!-- <<< user-owned (repo-customizations) -->

<!-- >>> managed by webpresso (planning-and-release) -->

## Safety boundaries

- Never commit secrets or credentials, or persist secret files (`.env*`, `.dev.vars*`); use `wp secrets doctor`/`wp secrets run` and shared audit surfaces.
- Never commit agent surfaces or hand-edit generated files; edit the catalog in webpresso/app.
- Never push to `main` directly, bypass hooks or verification gates, or treat publishable tarballs as non-public; keep CI green.
- Surface conflicts between this file and deeper repo instructions instead of silently ignoring either.

## Planning and release

- Blueprints: local SQLite store (`~/.webpresso/data/blueprints.sqlite`) synced with Platform (`wp login && wp blueprint sync`); generated planning files live under `.agent/planning/` (contracts, state, notepad, project memory). Update boundary contracts before claiming readiness when ownership, build boundaries, or package consumption changes.
- Releases: Changesets, `patch` by default; never bump versions or publish locally (`wp run changeset:status`).
- Packages: no `../` imports, no `.mjs`, `wp` > `vp` > `bun`, `"type": "module"`.

Full planning, release, package, and safety detail: `.agent/rules/planning-and-release.md`

## Repository map

Authoritative in `package.json#workspaces` and each `package.json#name` (or the generated `monorepo-navigation` skill).

## Tech stack

- Playwright
- TypeScript
- Vitest

<!-- <<< managed by webpresso (planning-and-release) -->

<!-- >>> user-owned (escalation-map) -->

## Escalation map

| Subsystem                                        | Owner   | Surface                                           |
| ------------------------------------------------ | ------- | ------------------------------------------------- |
| Worker pipeline core, Hono routes, edge adapters | `@ozby` | `apps/workers/**`                                 |
| SPA upload/compare/delete UI                     | `@ozby` | `apps/client/**`                                  |
| Pulumi R2 storage, deploy scripts, workflows     | `@ozby` | `infra/**`, `.github/workflows/**` (`CODEOWNERS`) |
| Hermetic + production E2E suites & drift audits  | `@ozby` | `apps/e2e/**`, `docs/architecture.contract.json`  |

<!-- <<< user-owned (escalation-map) -->
