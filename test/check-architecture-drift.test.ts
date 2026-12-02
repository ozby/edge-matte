import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { findRepoRoot } from "#scripts/lib/find-repo-root.ts";

const repoRoot = findRepoRoot(import.meta.dirname);

const FORBIDDEN_DOC_PATTERNS: readonly RegExp[] = [
  /segment-tmp/iu,
  /postinstall runs wp setup/iu,
  /during `postinstall`/iu,
  /runs `postinstall`/iu,
  /submission blocker/iu,
  /company-neutral/iu,
  /reviewer-visible/iu,
  /private task/iu,
  /React\/jsdom/u,
  /\b8-phase\b/u,
  /populate escalation map/iu,
];

export function findForbiddenDocMatches(content: string): RegExp[] {
  return FORBIDDEN_DOC_PATTERNS.filter((pattern) => pattern.test(content));
}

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
    "docs/edge-matte-execution-sheet.md",
    "docs/research/2026-05-27-cloudflare-native-image-transform-service.md",
    "docs/research/2026-05-27-image-transform-infra-best-practices.md",
    "docs/research/2026-05-28-background-removal-cloudflare-workers.md",
  ];

  for (const file of activeDocFiles) {
    const matches = findForbiddenDocMatches(read(file));
    assert.deepEqual(
      matches,
      [],
      `${file} must not match retired pattern(s): ${matches.map(String).join(", ")}`,
    );
  }

  for (const ignoreFile of [".gitignore", ".npmignore"]) {
    const lines = read(ignoreFile)
      .split(/\r?\n/u)
      .map((line) => line.trim());
    assert.ok(lines.includes("*.pdf"), `${ignoreFile} must exclude *.pdf files`);
  }

  if (existsSync(resolve(repoRoot, ".git"))) {
    const pdfFilesResult = spawnSync("git", ["ls-files", "*.pdf"], {
      cwd: repoRoot,
      encoding: "utf8",
    });
    assert.equal(pdfFilesResult.status, 0, pdfFilesResult.stderr);
    assert.equal(pdfFilesResult.stdout.trim(), "", "repository must not track any *.pdf files");
  }

  const smokeTestSource = read("apps/e2e/journeys/smoke.smoke.test.ts");
  assert.match(smokeTestSource, /it\("serves the SPA shell from \/"/u);
  assert.deepEqual(findForbiddenDocMatches(smokeTestSource), []);
});

void test("findForbiddenDocMatches flags planted framing and retired drift phrases", () => {
  const planted = "Retired reviewer-visible company-neutral copy using /internal/segment-tmp.";
  const matches = findForbiddenDocMatches(planted);
  assert.ok(matches.length >= 3);
  assert.deepEqual(findForbiddenDocMatches("EdgeMatte serves transparent PNG cutouts."), []);
});
