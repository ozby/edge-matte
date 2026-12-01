import { describe, expect, it, vi } from "vitest";
import { createApp } from "#adapters/hono/app";
import type { ProcessImageJobDeps } from "#core/process-image-job";

const stubDeps = (): ProcessImageJobDeps => ({
  repository: {
    async create() {},
    async update() {},
    async get() {
      return null;
    },
    async delete() {},
  },
  objectStore: {
    async putOriginal() {},
    async putProcessed() {},
    async getOriginal() {
      return null;
    },
    async getProcessed() {
      return null;
    },
    async deleteAll() {},
  },
  provider: {
    async removeBackground(input) {
      return input;
    },
  },
  transformer: {
    async flipHorizontalAsPng(input) {
      return input;
    },
  },
});

const createAssetsStub = (
  handler: () => Promise<Response>,
): { assets: Fetcher; calls: ReturnType<typeof vi.fn<() => Promise<Response>>> } => {
  const calls = vi.fn<() => Promise<Response>>(handler);
  const assets: Fetcher = {
    fetch: calls as Fetcher["fetch"],
    connect: (() => {
      throw new Error("unused socket connect");
    }) as Fetcher["connect"],
  };
  return { assets, calls };
};

const EXPECTED_HEADER_KEYS = [
  "content-security-policy",
  "x-content-type-options",
  "referrer-policy",
  "permissions-policy",
];

describe("security headers", () => {
  it("applies all baseline security headers to API responses", async () => {
    const app = createApp(stubDeps());
    const response = await app.fetch(new Request("https://edge-matte.ozby.dev/health"));

    expect(response.status).toBe(200);
    for (const key of EXPECTED_HEADER_KEYS) {
      expect(response.headers.get(key)).not.toBeNull();
    }
    expect(response.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(response.headers.get("content-security-policy")).not.toContain("fonts.googleapis.com");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("applies baseline security headers on paths with encoded line terminators", async () => {
    const app = createApp(stubDeps());
    for (const url of [
      "https://edge-matte.ozby.dev/health%0a",
      "https://edge-matte.ozby.dev/api/jobs/job_missing%0d%0a",
    ]) {
      const response = await app.fetch(new Request(url));
      for (const key of EXPECTED_HEADER_KEYS) {
        expect(response.headers.get(key)).not.toBeNull();
      }
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    }
  });
});

describe("static asset delegation (run_worker_first)", () => {
  it("serves public security config directly and never leaks secret-like fields", async () => {
    const { assets, calls } = createAssetsStub(
      async () => new Response("unexpected asset fallback"),
    );

    const app = createApp({
      ...stubDeps(),
      assets,
      securityConfig: {
        turnstile: {
          siteKey: "site_public_123",
          action: "upload",
          secretKey: "do-not-leak",
        },
      },
    });

    const response = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/security-config"),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      turnstile: {
        enabled: true,
        siteKey: "site_public_123",
        action: "upload",
      },
    });
    expect(calls).not.toHaveBeenCalled();
    expect(response.headers.get("content-security-policy")).toContain("default-src 'self'");
  });

  it("proxies unmatched routes to the ASSETS binding and applies security headers", async () => {
    const assetBody = "<!doctype html><title>EdgeMatte</title>";
    const { assets, calls } = createAssetsStub(
      async () =>
        new Response(assetBody, {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
    );

    const app = createApp({ ...stubDeps(), assets });
    const response = await app.fetch(new Request("https://edge-matte.ozby.dev/"));

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(assetBody);
    expect(calls).toHaveBeenCalledOnce();
    expect(response.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(response.headers.get("content-type")).toContain("text/html");
  });

  it("falls back to a placeholder when no ASSETS binding is wired (in-memory dev)", async () => {
    const app = createApp(stubDeps());
    const response = await app.fetch(new Request("https://edge-matte.ozby.dev/some/spa/route"));

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("EdgeMatte");
    expect(response.headers.get("content-security-policy")).toContain("default-src 'self'");
  });
});

describe("internal route isolation", () => {
  it("hard-rejects /internal/* paths instead of falling through to the SPA shell", async () => {
    const response = await createApp(stubDeps()).fetch(
      new Request("https://edge-matte.ozby.dev/internal/raw/anything"),
    );
    expect(response.status).toBe(404);
  });
});
