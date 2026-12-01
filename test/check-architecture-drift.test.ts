import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { findRepoRoot } from "#scripts/lib/find-repo-root.ts";

const repoRoot = findRepoRoot(import.meta.dirname);

function read(relativePath: string): string {
  return readFileSync(resolve(repoRoot, relativePath), "utf8");
}

void test("repo removes the local architecture-drift wrapper script", () => {
  assert.equal(existsSync(resolve(repoRoot, "scripts/check_architecture_drift.py")), false);
});

void test("repo surfaces call wp audit architecture-drift directly", () => {
  const files = ["README.md", "docs/release.md", ".github/workflows/ci.yml"];

  for (const file of files) {
    const content = read(file);
    assert.match(
      content,
      /wp audit architecture-drift --root \./u,
      `${file} must use the shared wp architecture-drift audit`,
    );
    assert.doesNotMatch(
      content,
      /check_architecture_drift\.py/u,
      `${file} must not reference the deleted local wrapper`,
    );
  }
});

void test("architecture contract and active docs stay aligned with live runtime and test surfaces", () => {
  const contractRaw = read("docs/architecture.contract.json");
  const contract = JSON.parse(contractRaw) as {
    rules?: Array<{ id: string; mustContain: string[] }>;
    blueprintPolicy?: { blueprintGlobs?: string[] };
  };

  assert.doesNotMatch(contractRaw, /segment-tmp/u);
  assert.deepEqual(contract.blueprintPolicy?.blueprintGlobs, [
    "blueprints/*/*.md",
    "blueprints/*/*/_overview.md",
  ]);
  assert.ok(
    contract.rules?.some(
      (rule) => rule.id === "production-domain" && rule.mustContain.includes("edge-matte.ozby.dev"),
    ),
  );
  assert.ok(
    contract.rules?.some(
      (rule) =>
        rule.id === "webpresso-quality-reuse" &&
        rule.mustContain.includes("Webpresso") &&
        rule.mustContain.includes("vite-plus"),
    ),
  );

  const clientStateSource = read("apps/client/src/state.ts");
  const uiPhaseCount = new Set(
    Array.from(clientStateSource.matchAll(/\bphase:\s*"([^"]+)"/gu), (match) => match[1]),
  ).size;
  assert.equal(uiPhaseCount, 10);
  assert.match(read("README.md"), new RegExp(`\\b${uiPhaseCount}-phase\\b`, "u"));

  const clientPkg = JSON.parse(read("apps/client/package.json")) as {
    devDependencies?: Record<string, string>;
  };
  assert.ok("happy-dom" in (clientPkg.devDependencies ?? {}));
  assert.match(read("docs/architecture.md"), /happy-dom/u);
  assert.match(read("docs/architecture.md"), /env\.IMAGES/u);

  const activeDocFiles = [
    "README.md",
    "CONTRIBUTING.md",
    "VISION.md",
    "AGENTS.md",
    "docs/architecture.md",
    "docs/research/2026-05-27-cloudflare-native-image-transform-service.md",
    "docs/research/2026-05-28-background-removal-cloudflare-workers.md",
  ];

  const forbiddenPatterns = [
    /task\.pdf/iu,
    /segment-tmp/iu,
    /postinstall runs wp setup/iu,
    /during `postinstall`/iu,
    /runs `postinstall`/iu,
    /YC company/iu,
    /interview exercise/iu,
    /submission blocker/iu,
    /React\/jsdom/u,
    /\b8-phase\b/u,
    /populate escalation map/iu,
  ];

  for (const file of activeDocFiles) {
    const content = read(file);
    for (const pattern of forbiddenPatterns) {
      assert.doesNotMatch(content, pattern, `${file} must not match retired pattern ${pattern}`);
    }
  }
});
