import { test } from "vitest";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { findRepoRoot } from "#scripts/lib/find-repo-root.ts";

const REPO_ROOT = findRepoRoot(import.meta.dirname);

void test("absolute path policy audit passes on the repo", () => {
  const output = execFileSync("wp", ["audit", "absolute-path-policy", "--root", "."], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    env: { ...process.env, WP_SKIP_UPDATE_CHECK: "1" },
  });
  assert.match(output, /audit absolute-path-policy passed/u);
});
