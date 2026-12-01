import { describe, expect, it, vi } from "vitest";
import { createApp } from "#adapters/hono/app";
import { TURNSTILE_TOKEN_FIELD, type TurnstileSecurityConfig } from "#adapters/hono/abuse-guard";
import type { ProcessImageJobDeps } from "#core/process-image-job";

const PNG_BYTES = Uint8Array.of(
  0x89,
  0x50,
  0x4e,
  0x47,
  0x0d,
  0x0a,
  0x1a,
  0x0a,
  0x00,
  0x00,
  0x00,
  0x0d,
  0x49,
  0x48,
  0x44,
  0x52,
  0x00,
  0x00,
  0x00,
  0x01,
  0x00,
  0x00,
  0x00,
  0x01,
);

const createDeps = () => {
  const deps = {
    repository: {
      create: vi.fn<() => Promise<void>>(async () => {}),
      update: vi.fn<() => Promise<void>>(async () => {}),
      get: vi.fn<() => Promise<null>>(async () => null),
      delete: vi.fn<() => Promise<void>>(async () => {}),
    },
    objectStore: {
      putOriginal: vi.fn<() => Promise<void>>(async () => {}),
      putProcessed: vi.fn<() => Promise<void>>(async () => {}),
      getOriginal: vi.fn<() => Promise<null>>(async () => null),
      getProcessed: vi.fn<() => Promise<null>>(async () => null),
      deleteAll: vi.fn<() => Promise<void>>(async () => {}),
    },
    provider: {
      removeBackground: vi.fn<(input: Blob) => Promise<Blob>>(async (input) => input),
    },
    transformer: {
      flipHorizontalAsPng: vi.fn<(input: Blob) => Promise<Blob>>(async (input) => input),
    },
  } satisfies ProcessImageJobDeps;
  return deps;
};

const createForm = (token?: string) => {
  const form = new FormData();
  form.set("file", new File([PNG_BYTES], "sample.png", { type: "image/png" }));
  if (token) {
    form.set(TURNSTILE_TOKEN_FIELD, token);
  }
  return form;
};

const createSecureApp = ({
  deps = createDeps(),
  fetchImpl = vi.fn<typeof fetch>(),
  turnstile = {},
}: {
  deps?: ReturnType<typeof createDeps>;
  fetchImpl?: typeof fetch;
  turnstile?: TurnstileSecurityConfig;
} = {}) => ({
  app: createApp({
    ...deps,
    fetchImpl,
    securityConfig: {
      turnstile: {
        siteKey: "site_public_123",
        secretKey: "secret_private_123",
        action: "upload",
        expectedHostname: "edge-matte.ozby.dev",
        timeoutMs: 25,
        ...turnstile,
      },
    },
  }),
  deps,
  fetchImpl,
});

describe("turnstile abuse guard", () => {
  it("rejects missing tokens before processing", async () => {
    const { app, deps, fetchImpl } = createSecureApp();

    const response = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", {
        method: "POST",
        body: createForm(),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: "invalid_request" } });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(deps.repository.create).not.toHaveBeenCalled();
  });

  it("rejects timeout-or-duplicate siteverify results", async () => {
    const { app, deps } = createSecureApp({
      fetchImpl: vi.fn<typeof fetch>(async () =>
        Response.json({
          success: false,
          "error-codes": ["timeout-or-duplicate"],
        }),
      ),
    });

    const response = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", {
        method: "POST",
        body: createForm("token-123"),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: "invalid_request" } });
    expect(deps.repository.create).not.toHaveBeenCalled();
  });

  it("rejects hostname mismatches", async () => {
    const { app } = createSecureApp({
      fetchImpl: vi.fn<typeof fetch>(async () =>
        Response.json({
          success: true,
          hostname: "attacker.example",
          action: "upload",
        }),
      ),
    });

    const response = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", {
        method: "POST",
        body: createForm("token-123"),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: "invalid_request" } });
  });

  it("rejects action mismatches", async () => {
    const { app } = createSecureApp({
      fetchImpl: vi.fn<typeof fetch>(async () =>
        Response.json({
          success: true,
          hostname: "edge-matte.ozby.dev",
          action: "signup",
        }),
      ),
    });

    const response = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", {
        method: "POST",
        body: createForm("token-123"),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: "invalid_request" } });
  });

  it("fails loudly when a site key exists without a secret contract", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const { app } = createSecureApp({
      fetchImpl,
      turnstile: {
        secretKey: "",
      },
    });

    const response = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", {
        method: "POST",
        body: createForm("token-123"),
      }),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: { code: "internal_error" } });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects bounded siteverify timeouts", async () => {
    const abortError = Object.assign(new Error("aborted"), { name: "AbortError" });
    const { app, deps } = createSecureApp({
      fetchImpl: vi.fn<typeof fetch>(async () => {
        throw abortError;
      }),
    });

    const response = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", {
        method: "POST",
        body: createForm("token-123"),
      }),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: { code: "internal_error" } });
    expect(deps.repository.create).not.toHaveBeenCalled();
  });

  it("accepts valid tokens, parses FormData once without cloning raw body, and allows processing to continue", async () => {
    const { app, deps, fetchImpl } = createSecureApp({
      fetchImpl: vi.fn<typeof fetch>(async () =>
        Response.json({
          success: true,
          hostname: "edge-matte.ozby.dev",
          action: "upload",
        }),
      ),
    });

    const request = new Request("https://edge-matte.ozby.dev/api/jobs", {
      method: "POST",
      body: createForm("token-123"),
    });
    const cloneSpy = vi.spyOn(request, "clone");

    const response = await app.fetch(request);

    expect(response.status).toBe(201);
    expect(cloneSpy).not.toHaveBeenCalled();
    expect(deps.repository.create).toHaveBeenCalledOnce();
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("rejects oversized Turnstile multipart payloads via bodyLimit before parsing or calling siteverify", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const { app, deps } = createSecureApp({ fetchImpl });

    const oversized = new Uint8Array(8 * 1024 * 1024 + 128 * 1024);
    const form = new FormData();
    form.set("file", new File([oversized], "too-big.png", { type: "image/png" }));
    form.set(TURNSTILE_TOKEN_FIELD, "token-123");

    const response = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", {
        method: "POST",
        body: form,
      }),
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: { code: "file_too_large" } });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(deps.repository.create).not.toHaveBeenCalled();
  });

  it("rejects malformed multipart bodies on Turnstile-protected uploads with 400 invalid_request", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const { app, deps } = createSecureApp({ fetchImpl });

    const response = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", {
        method: "POST",
        headers: { "content-type": "multipart/form-data; boundary=broken" },
        body: "not-a-valid-multipart-payload",
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: "invalid_request" } });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(deps.repository.create).not.toHaveBeenCalled();
  });
});
