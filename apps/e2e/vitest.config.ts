import { nodeConfig } from "@webpresso/app-config/vitest/node";
import type { ViteUserConfig } from "vite-plus/test/config";

const base = nodeConfig as ViteUserConfig;

// Disable orphan-tripwire for apps/e2e unit tests: journeys/*.test.ts are intentionally
// executed exclusively through vitest.journeys.config.ts via `wp e2e`.
export default {
  ...base,
  test: {
    ...base.test,
    globalSetup: [],
  },
} satisfies ViteUserConfig;
