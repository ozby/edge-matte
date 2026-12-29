<!-- >>> managed by webpresso (operating-contract) -->

# Operating Contract

## Setup after clone

```bash
vp install && wp run setup:agent
```

Run it in every fresh worktree before the first commit; `wp worktree new` hydrates deps itself.

The Webpresso catalog is the source of truth for generated agent surfaces; `wp`
owns the end-user command surface.

- Host CLIs live on `PATH` (see `.agent/rules/supported-agent-clis.md`); add-on: `wp install oh-my opencode` (`openagent`); WP scopes use `wp update`.
- `wp setup` repairs the managed `.gitignore` block for regenerated surfaces.
- Keep `@webpresso/app-config` as the only local Webpresso config package.
- `.agent/rules/` is authoritative policy: read the rule matching your task.
- Track instruction sources; ignore other generated/runtime surfaces (`.agents/`, `.antigravity/`, `.codex/`, `.gemini/`, `.opencode/`).
- Keep the generated default `AGENTS.md` under 8 KB.

Codex routing instruction surface:
<wp_instruction_surface host="codex" artifact="AGENTS.md" source="wp_routing">
<host_contract>
<native_tool_families>blueprint, quality, pr-workflow, review, session-memory, tool-discovery, worktree, ultragoal</native_tool_families>
<cli_discovery>CLI: `wp help --json`, then `wp &lt;command&gt; --help`. MCP: filter `tool_surface` by family/query; print matched names only, then request one exact schema. Blueprint: one slug; summary, revision ID, task states; evidence/reviews on demand. No full descriptors.</cli_discovery>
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
- From a workspace parent, use `git -C "$repo" ls-files` and `rg -g '*.ts' pattern "$repo/src"` for the chosen checkout.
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

- **Architecture SSOT order:** `docs/architecture.md` > `docs/architecture.contract.json` > active blueprints > `docs/research/`. Update disagreements in the same change.
- **Blueprint linkage:** Active blueprints link `docs/architecture.md` and `docs/architecture.contract.json`, target `edge-matte.ozby.dev`, and include `## Architecture before` / `## Architecture after` when changing runtime topology, ports/adapters, deployment shape, storage boundaries, queue strategy, state machine, or public contract.
- **Architecture drift:** Run `wp audit architecture-drift --root .` before claiming completion on architecture, blueprint, deployment, or boundary changes.
- **Design:** Keep one pure pipeline core; add ports only at real side-effect boundaries.
- **Enforced checks:** `.husky/pre-commit` runs `wp audit secrets-policy`, `wp audit absolute-path-policy --root .`, `wp audit secrets-config`, and `wp audit secret-provider-quarantine`. Also use `wp run verify:secrets`, `verify:paths` (prefer `wp audit absolute-path-policy --root .`), and `wp run audit:secret-provider-quarantine`.
- **Tooling:** `wp`, `vp`, and `wp audit` are expected globally on `PATH` (not as repo-local npm dependencies).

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
