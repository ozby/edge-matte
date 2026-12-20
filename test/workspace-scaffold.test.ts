import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { findRepoRoot } from "#scripts/lib/find-repo-root.ts";

const root = findRepoRoot(import.meta.dirname);

interface PackageJsonContract {
  scripts: Record<string, string>;
}

function readJson(relativePath: string): PackageJsonContract {
  return JSON.parse(readFileSync(resolve(root, relativePath), "utf8")) as PackageJsonContract;
}

function readText(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

void test("root package.json keeps vp for recursive build and wp for quality lanes", () => {
  const pkg = readJson("package.json");
  assert.equal(
    pkg.scripts.build,
    "vp run --filter @edge-matte/client build && vp run --filter @edge-matte/worker build",
  );
  for (const [script, expected] of [
    ["lint", "wp lint"],
    [
      "check-types",
      "vp run --filter @edge-matte/client check-types && vp run --filter @edge-matte/e2e check-types && vp run --filter @edge-matte/worker check-types && vp run --filter @edge-matte/infra check-types && vp exec tsc -p tsconfig.json --noEmit",
    ],
    [
      "test",
      'vp run --filter @edge-matte/client test && vp run --filter @edge-matte/e2e test && vp run --filter @edge-matte/worker test && vp run --filter @edge-matte/infra test && node --test "test/**/*.test.ts"',
    ],
    ["e2e", "wp e2e"],
  ]) {
    assert.equal(pkg.scripts[script], expected, `${script} must use the wp surface`);
  }
});

void test("required workspace config files exist", () => {
  for (const file of [
    "bunfig.toml",
    "bun.lock",
    "tsconfig.json",
    "apps/workers/wrangler.toml",
    "webpresso.config.ts",
    "webpresso.config.ts",
    "apps/workers/package.json",
    "apps/client/package.json",
    "apps/e2e/package.json",
  ]) {
    assert.ok(existsSync(resolve(root, file)), `missing ${file}`);
  }
});

void test("apps/workers/wrangler.toml declares ASSETS binding and production route", () => {
  const wrangler = readText("apps/workers/wrangler.toml");
  assert.match(wrangler, /binding\s*=\s*"ASSETS"/u);
  assert.match(wrangler, /edge-matte\.ozby\.dev/u);
  assert.match(wrangler, /custom_domain\s*=\s*true/u);
});

void test("webpresso.config.ts wires the e2e host adapter", () => {
  const config = readText("webpresso.config.ts");
  assert.match(config, /hostAdapterModule/u);
  assert.match(config, /\.\/apps\/e2e\/src\/webpresso-host-adapter/u);
  assert.match(config, /deploy:\s*\{/u);
  assert.match(config, /metadataPath:\s*"infra\/release-metadata\.production\.json"/u);
});

void test("configured e2e host adapter stays importable on the Node ESM surface", async () => {
  const moduleHref = pathToFileURL(resolve(root, "apps/e2e/src/webpresso-host-adapter.ts")).href;
  const module = await import(moduleHref);
  assert.equal(typeof module.buildExecutionPlan, "function");
});

void test("webpresso.config.ts is the repo config, not a re-export of a legacy file", () => {
  const config = readText("webpresso.config.ts");
  assert.match(config, /export const webpressoConfig/u);
  // Regression guard. This file used to re-export agentKitConfig from
  // agent-kit.config.ts and was never consulted: config resolution returns the
  // FIRST candidate file that exists and does not fall through on an export
  // mismatch, so the legacy file won every time and this shim was dead weight.
  assert.doesNotMatch(config, /agent-kit/u);
  assert.equal(existsSync(resolve(root, "agent-kit.config.ts")), false);
});

void test("deprecated local setup scaffolds are absent from the repo", () => {
  const pkg = readJson("package.json");
  assert.equal(
    existsSync(resolve(root, ".github/actions", ["setup", "webpresso"].join("-"), "action.yml")),
    false,
  );
  assert.equal(existsSync(resolve(root, "scripts", "resolve-webpresso-cli-versions.js")), false);
  assert.equal(pkg.scripts.postinstall, undefined);
});

void test("apps/e2e exposes smoke suite manifest wiring", () => {
  const manifest = readText("apps/e2e/src/e2e-suite-manifest.ts");
  assert.match(manifest, /id:\s*['"]smoke['"]/u);
  assert.match(manifest, /journeys\/smoke\.smoke\.test\.ts/u);
  assert.ok(existsSync(resolve(root, "apps/e2e/journeys/smoke.smoke.test.ts")));
  assert.ok(existsSync(resolve(root, "apps/e2e/src/webpresso-host-adapter.ts")));
});

void test("secret onboarding docs exist without forbidden local secret files", () => {
  assert.ok(existsSync(resolve(root, "docs/secrets.md")));
  assert.ok(existsSync(resolve(root, ".env.example")));
  for (const forbidden of [".dev.vars", ".dev.vars.example", ".env", ".env.local"]) {
    assert.equal(existsSync(resolve(root, forbidden)), false, `${forbidden} must not exist`);
  }
});

void test(".prettierignore protects AGENTS.md and blueprints from formatter digest drift", () => {
  const entries = readText(".prettierignore")
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
  assert.ok(entries.includes("AGENTS.md"), ".prettierignore must exclude AGENTS.md");
  assert.ok(
    entries.includes("blueprints/") || entries.includes("blueprints"),
    ".prettierignore must exclude blueprints/ so vp fmt never mutates sealed review artifacts",
  );
});

void test("client and worker share the cf-turnstile-response multipart field name", () => {
  const clientApi = readText("apps/client/src/api.ts");
  const workerGuard = readText("apps/workers/src/adapters/hono/abuse-guard.ts");
  assert.match(clientApi, /"cf-turnstile-response"/u);
  assert.match(workerGuard, /"cf-turnstile-response"/u);
});
