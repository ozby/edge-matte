import assert from "node:assert/strict";
import { test } from "vitest";
import { webpressoDeployAdapter } from "#infra-deploy/webpresso-deploy-adapter";

void test("production dry-run uses wrangler without credentials", () => {
  const plan = webpressoDeployAdapter.createPlan({ lane: "prd", dryRun: true });

  assert.equal(plan.lane, "prd");
  assert.deepEqual(plan.requiredCredentials, []);
  assert.equal(plan.steps.length, 1);
  assert.deepEqual(plan.steps[0], {
    kind: "command",
    id: "wrangler-dry-run",
    label: "Validate Cloudflare Worker deploy without publishing",
    command: "vp",
    args: [
      "exec",
      "--filter",
      "@edge-matte/worker",
      "--",
      "wrangler",
      "deploy",
      "--dry-run",
      "--config",
      "wrangler.toml",
      "--env",
      "production",
    ],
    cwd: plan.steps[0]?.cwd,
    runtimeProfile: "none",
  });
});

void test("preview_main deploy maps the internal lane id to the preview script lane", () => {
  const plan = webpressoDeployAdapter.createPlan({ lane: "preview_main", dryRun: false });

  assert.deepEqual(plan.requiredCredentials, ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ZONE_ID"]);
  assert.equal(plan.steps.length, 1);
  const step = plan.steps[0];
  assert.equal(step?.kind, "command");
  if (!step || step.kind !== "command") throw new Error("expected command step");
  assert.equal(step.runtimeProfile, "secrets-only");
  assert.equal(step.args.at(-2), "--lane");
  assert.equal(step.args.at(-1), "preview-main");
});

void test("preview_pr_<n> deploy preserves the PR number in the preview script lane", () => {
  const plan = webpressoDeployAdapter.createPlan({ lane: "preview_pr_123", dryRun: false });

  assert.deepEqual(plan.requiredCredentials, ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ZONE_ID"]);
  assert.equal(plan.steps.length, 1);
  const step = plan.steps[0];
  assert.equal(step?.kind, "command");
  if (!step || step.kind !== "command") throw new Error("expected command step");
  assert.equal(step.args.at(-2), "--lane");
  assert.equal(step.args.at(-1), "preview-pr-123");
});

void test("preview dry-runs validate the generated preview config without publishing", () => {
  const plan = webpressoDeployAdapter.createPlan({ lane: "preview_pr_42", dryRun: true });

  assert.deepEqual(plan.requiredCredentials, []);
  assert.equal(plan.steps.length, 1);
  const step = plan.steps[0];
  assert.equal(step?.kind, "command");
  if (!step || step.kind !== "command") throw new Error("expected command step");
  assert.equal(step.runtimeProfile, "none");
  assert.deepEqual(step.args.slice(-3), ["--lane", "preview-pr-42", "--dry-run"]);
});

void test("production deploy delegates exact smoke stages to the shared deploy plan", () => {
  const plan = webpressoDeployAdapter.createPlan({
    lane: "prd",
    dryRun: false,
    releaseVersion: "1.2.3",
  });

  assert.deepEqual(plan.requiredCredentials, ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"]);
  assert.equal(plan.releaseVersion, "1.2.3");
  assert.equal(plan.steps.length, 5);
  const deployStep = plan.steps[0];
  assert.equal(deployStep?.kind, "command");
  if (!deployStep || deployStep.kind !== "command") throw new Error("expected command step");
  assert.deepEqual(deployStep, {
    kind: "command",
    id: "edge-matte-deploy",
    label: "Run edge-matte prd deploy script",
    command: "bun",
    args: [deployStep.args[0], "--skip-smoke"],
    cwd: deployStep.cwd,
    runtimeProfile: "secrets-only",
  });

  const stageIds = plan.steps.slice(1).map((step) => step.id);
  assert.deepEqual(stageIds, [
    "production-health",
    "production-homepage",
    "production-smoke",
    "production-journey",
  ]);
});

void test("unsupported lanes fail fast", () => {
  assert.throws(
    () => webpressoDeployAdapter.createPlan({ lane: "preview", dryRun: false }),
    /Unsupported deploy lane: preview/u,
  );
});
