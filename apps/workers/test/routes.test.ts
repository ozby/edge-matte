import { describe, expect, it, vi } from "vitest";
import { createApp } from "#adapters/hono/app";
import { createImageJob } from "#core/image-job";
import { MAX_UPLOAD_BYTES } from "#core/process-image-job";
import workerEntry, { createWorkerApp, getOrCreateWorkerApp, type WorkerEnv } from "#index";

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

describe("worker routes", () => {
  it("serves a stable public security-config contract in explicit local/mock mode", async () => {
    const app = createWorkerApp();

    const response = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/security-config"),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      turnstile: {
        enabled: false,
        siteKey: null,
        action: "upload",
      },
    });
    expect(response.headers.get("content-security-policy")).toContain("default-src 'self'");
  });

  it("handles create, status, image, and delete routes in explicit local/mock mode", async () => {
    const app = createWorkerApp();

    const form = new FormData();
    form.set("file", new File([PNG_BYTES], "sample.png", { type: "image/png" }));

    const createResponse = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", {
        method: "POST",
        body: form,
      }),
    );
    expect(createResponse.status).toBe(201);
    const created = (await createResponse.json()) as {
      id: string;
      status: string;
      imageUrl: string;
      originalImageUrl: string;
      resultUrl: string;
      pollUrl: string;
      deleteToken: string;
    };
    expect(created.status).toBe("ready");
    expect(created.imageUrl).toBe(`https://edge-matte.ozby.dev/i/${created.id}`);
    expect(created.originalImageUrl).toBe(`https://edge-matte.ozby.dev/i/${created.id}/original`);
    expect(created.resultUrl).toBe(`https://edge-matte.ozby.dev/r/${created.id}`);
    expect(created.pollUrl).toContain("/api/jobs/");

    const statusResponse = await app.fetch(
      new Request(`https://edge-matte.ozby.dev/api/jobs/${created.id}`),
    );
    expect(statusResponse.status).toBe(200);
    expect((await statusResponse.json()) as { id: string }).toMatchObject({
      id: created.id,
      imageUrl: created.imageUrl,
      originalImageUrl: created.originalImageUrl,
      resultUrl: created.resultUrl,
    });

    const imageResponse = await app.fetch(
      new Request(`https://edge-matte.ozby.dev/i/${created.id}`),
    );
    expect(imageResponse.status).toBe(200);
    expect(imageResponse.headers.get("content-type")).toContain("image/");
    expect(imageResponse.headers.get("cache-control")).toBe("no-store");

    const originalResponse = await app.fetch(
      new Request(`https://edge-matte.ozby.dev/i/${created.id}/original`),
    );
    expect(originalResponse.status).toBe(200);
    expect(originalResponse.headers.get("content-type")).toContain("image/png");
    expect(originalResponse.headers.get("cache-control")).toBe("no-store");

    const deleteResponse = await app.fetch(
      new Request(`https://edge-matte.ozby.dev/api/jobs/${created.id}`, {
        method: "DELETE",
        body: JSON.stringify({ deleteToken: created.deleteToken }),
        headers: { "content-type": "application/json" },
      }),
    );
    expect(deleteResponse.status).toBe(204);

    const missingResponse = await app.fetch(
      new Request(`https://edge-matte.ozby.dev/api/jobs/${created.id}`),
    );
    expect(missingResponse.status).toBe(404);
    expect((await app.fetch(new Request(created.imageUrl))).status).toBe(404);
    expect((await app.fetch(new Request(created.originalImageUrl))).status).toBe(404);
  });

  it("returns contract errors for invalid upload and delete token", async () => {
    const app = createWorkerApp();

    const oversized = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    const form = new FormData();
    form.set("file", new File([oversized], "big.png", { type: "image/png" }));
    const tooLarge = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", { method: "POST", body: form }),
    );
    expect(tooLarge.status).toBe(413);
    expect(await tooLarge.json()).toEqual({ error: { code: "file_too_large" } });

    const badForm = new FormData();
    badForm.set("file", new File([Uint8Array.of(0x00, 0x11)], "bad.bin", { type: "image/png" }));
    const badMedia = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", { method: "POST", body: badForm }),
    );
    expect(badMedia.status).toBe(415);
    expect(await badMedia.json()).toEqual({ error: { code: "unsupported_media_type" } });

    const riffWaveForm = new FormData();
    riffWaveForm.set(
      "file",
      new File(
        [Uint8Array.of(0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45)],
        "spoof.webp",
        { type: "image/webp" },
      ),
    );
    const spoofedWebp = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", { method: "POST", body: riffWaveForm }),
    );
    expect(spoofedWebp.status).toBe(415);
    expect(await spoofedWebp.json()).toEqual({ error: { code: "unsupported_media_type" } });
  });

  it("accepts exact 8 MiB multipart uploads while rejecting malformed multipart and JSON payloads with 400", async () => {
    const app = createWorkerApp();

    const exact = new Uint8Array(MAX_UPLOAD_BYTES);
    exact.set(PNG_BYTES);
    const exactForm = new FormData();
    exactForm.set("file", new File([exact], "exact.png", { type: "image/png" }));
    const exactResponse = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", { method: "POST", body: exactForm }),
    );
    expect(exactResponse.status).toBe(201);
    const created = (await exactResponse.json()) as { id: string; deleteToken: string };
    expect(created.id).toMatch(/^job_[a-zA-Z0-9_-]{1,64}$/u);

    const malformedMultipart = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", {
        method: "POST",
        headers: { "content-type": "multipart/form-data; boundary=broken" },
        body: "--invalid--",
      }),
    );
    expect(malformedMultipart.status).toBe(400);
    expect(await malformedMultipart.json()).toEqual({ error: { code: "invalid_request" } });

    const invalidDeletePayloads: Array<{ body?: string; headers?: Record<string, string> }> = [
      {},
      { body: "{not-json", headers: { "content-type": "application/json" } },
      { body: "null", headers: { "content-type": "application/json" } },
      { body: "123", headers: { "content-type": "application/json" } },
      { body: "[]", headers: { "content-type": "application/json" } },
      { body: JSON.stringify({}), headers: { "content-type": "application/json" } },
    ];
    for (const payload of invalidDeletePayloads) {
      const response = await app.fetch(
        new Request(`https://edge-matte.ozby.dev/api/jobs/${created.id}`, {
          method: "DELETE",
          ...payload,
        }),
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: { code: "invalid_request" } });
    }
  });

  it("rejects malformed job IDs with 404 image_not_found before touching R2", async () => {
    const repoGet = vi.fn<() => Promise<null>>(async () => null);
    const repoDelete = vi.fn<() => Promise<void>>(async () => undefined);
    const getProcessed = vi.fn<() => Promise<null>>(async () => null);
    const getOriginal = vi.fn<() => Promise<null>>(async () => null);
    const app = createApp({
      repository: {
        create: vi.fn<() => Promise<void>>(async () => undefined),
        update: vi.fn<() => Promise<void>>(async () => undefined),
        get: repoGet,
        delete: repoDelete,
      },
      objectStore: {
        putOriginal: vi.fn<() => Promise<void>>(async () => undefined),
        putProcessed: vi.fn<() => Promise<void>>(async () => undefined),
        getOriginal,
        getProcessed,
        deleteAll: vi.fn<() => Promise<void>>(async () => undefined),
      },
      provider: { removeBackground: async (input) => input },
      transformer: { flipHorizontalAsPng: async (input) => input },
    });

    const { job } = await createImageJob({ appOrigin: "https://edge-matte.ozby.dev" });
    expect(job.id).toMatch(/^job_[a-zA-Z0-9_-]{1,64}$/u);

    for (const invalidId of ["missing", "bad_id", "job!bad", `job_${"a".repeat(65)}`]) {
      const getJobRes = await app.fetch(
        new Request(`https://edge-matte.ozby.dev/api/jobs/${invalidId}`),
      );
      expect(getJobRes.status).toBe(404);
      expect(await getJobRes.json()).toEqual({ error: { code: "image_not_found" } });

      const getImageRes = await app.fetch(
        new Request(`https://edge-matte.ozby.dev/i/${invalidId}`),
      );
      expect(getImageRes.status).toBe(404);
      expect(await getImageRes.json()).toEqual({ error: { code: "image_not_found" } });

      const getOriginalRes = await app.fetch(
        new Request(`https://edge-matte.ozby.dev/i/${invalidId}/original`),
      );
      expect(getOriginalRes.status).toBe(404);
      expect(await getOriginalRes.json()).toEqual({ error: { code: "image_not_found" } });

      const deleteRes = await app.fetch(
        new Request(`https://edge-matte.ozby.dev/api/jobs/${invalidId}`, {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ deleteToken: "token" }),
        }),
      );
      expect(deleteRes.status).toBe(404);
      expect(await deleteRes.json()).toEqual({ error: { code: "image_not_found" } });
    }

    expect(repoGet).not.toHaveBeenCalled();
    expect(repoDelete).not.toHaveBeenCalled();
    expect(getProcessed).not.toHaveBeenCalled();
    expect(getOriginal).not.toHaveBeenCalled();
  });

  it("allows DELETE /api/jobs/:id payloads up to 4096 bytes and rejects >4096-byte buffered or streamed payloads before R2 lookup", async () => {
    const repoGet = vi.fn<() => Promise<null>>(async () => null);
    const deleteAll = vi.fn<() => Promise<void>>(async () => undefined);
    const app = createApp({
      repository: {
        create: vi.fn<() => Promise<void>>(async () => undefined),
        update: vi.fn<() => Promise<void>>(async () => undefined),
        get: repoGet,
        delete: vi.fn<() => Promise<void>>(async () => undefined),
      },
      objectStore: {
        putOriginal: vi.fn<() => Promise<void>>(async () => undefined),
        putProcessed: vi.fn<() => Promise<void>>(async () => undefined),
        getOriginal: vi.fn<() => Promise<null>>(async () => null),
        getProcessed: vi.fn<() => Promise<null>>(async () => null),
        deleteAll,
      },
      provider: { removeBackground: async (input) => input },
      transformer: { flipHorizontalAsPng: async (input) => input },
    });

    const base = JSON.stringify({ deleteToken: "wrong", pad: "" });
    const exactPadLength = 4096 - new TextEncoder().encode(base).byteLength;
    const exact4096Body = JSON.stringify({ deleteToken: "wrong", pad: "x".repeat(exactPadLength) });
    expect(new TextEncoder().encode(exact4096Body).byteLength).toBe(4096);

    const allowedRes = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs/job_1234", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: exact4096Body,
      }),
    );
    expect(allowedRes.status).toBe(404);
    expect(repoGet).toHaveBeenCalledTimes(1);

    const allowedStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(JSON.stringify({ deleteToken: "wrong" })));
        controller.close();
      },
    });
    const allowedStreamRes = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs/job_1234", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: allowedStream,
        duplex: "half",
      } as RequestInit),
    );
    expect(allowedStreamRes.status).toBe(404);
    expect(repoGet).toHaveBeenCalledTimes(2);

    repoGet.mockClear();
    const body4097 = JSON.stringify({ deleteToken: "wrong", pad: "x".repeat(exactPadLength + 1) });
    expect(new TextEncoder().encode(body4097).byteLength).toBe(4097);

    const rejectedRes = await app.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs/job_1234", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: body4097,
      }),
    );
    expect(rejectedRes.status).toBe(413);
    expect(rejectedRes.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(rejectedRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await rejectedRes.json()).toEqual({ error: { code: "file_too_large" } });

    const chunkedStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(body4097));
        controller.close();
      },
    });
    const streamedReq = new Request("https://edge-matte.ozby.dev/api/jobs/job_1234", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: chunkedStream,
      duplex: "half",
    } as RequestInit);
    expect(streamedReq.headers.has("content-length")).toBe(false);

    const streamedRes = await app.fetch(streamedReq);
    expect(streamedRes.status).toBe(413);
    expect(await streamedRes.json()).toEqual({ error: { code: "file_too_large" } });
    expect(repoGet).not.toHaveBeenCalled();
    expect(deleteAll).not.toHaveBeenCalled();
  });

  it("reuses cached worker apps per env identity, isolates distinct env instances, forwards ctx, and returns 502 on missing IMAGES", async () => {
    const createBucket = (): R2Bucket =>
      ({
        put: vi.fn<() => Promise<null>>(async () => null),
        get: vi.fn<() => Promise<null>>(async () => null),
        delete: vi.fn<() => Promise<void>>(async () => undefined),
      }) as unknown as R2Bucket;

    const envA: WorkerEnv = {
      APP_ORIGIN: "https://edge-matte.ozby.dev",
      IMAGES_BUCKET: createBucket(),
      ASSETS: {
        fetch: vi.fn<() => Promise<Response>>(async () => new Response("ok")),
        connect: (() => {
          throw new Error("unused");
        }) as Fetcher["connect"],
      },
      TURNSTILE_SITE_KEY: "site_a",
      TURNSTILE_SECRET_KEY: "secret_a",
    };
    const envB: WorkerEnv = {
      ...envA,
      TURNSTILE_SITE_KEY: "site_b",
      TURNSTILE_SECRET_KEY: "secret_b",
    };

    expect(getOrCreateWorkerApp(envA)).toBe(getOrCreateWorkerApp(envA));
    expect(getOrCreateWorkerApp(envA)).not.toBe(getOrCreateWorkerApp(envB));

    const ctx = {
      waitUntil: vi.fn<(promise: Promise<unknown>) => void>(),
      passThroughOnException: vi.fn<() => void>(),
      props: {},
    } as unknown as ExecutionContext;

    const resA = await workerEntry.fetch(
      new Request("https://edge-matte.ozby.dev/api/security-config"),
      envA,
      ctx,
    );
    expect(resA.status).toBe(200);
    expect(await resA.json()).toMatchObject({ turnstile: { siteKey: "site_a" } });

    const resB = await workerEntry.fetch(
      new Request("https://edge-matte.ozby.dev/api/security-config"),
      envB,
      ctx,
    );
    expect(resB.status).toBe(200);
    expect(await resB.json()).toMatchObject({ turnstile: { siteKey: "site_b" } });

    const noImagesEnv: WorkerEnv = {
      APP_ORIGIN: "https://edge-matte.ozby.dev",
      IMAGES_BUCKET: createBucket(),
      ASSETS: envA.ASSETS,
    };
    const form = new FormData();
    form.set("file", new File([PNG_BYTES], "sample.png", { type: "image/png" }));
    const missingImagesRes = await workerEntry.fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs", { method: "POST", body: form }),
      noImagesEnv,
      ctx,
    );
    expect(missingImagesRes.status).toBe(502);
    expect(await missingImagesRes.json()).toEqual({
      error: { code: "background_provider_failed" },
    });

    const encodedBadIdRes = await createWorkerApp().fetch(
      new Request("https://edge-matte.ozby.dev/api/jobs/job%2Fbad"),
    );
    expect(encodedBadIdRes.status).toBe(404);
    expect(await encodedBadIdRes.json()).toEqual({ error: { code: "image_not_found" } });
  });
});
