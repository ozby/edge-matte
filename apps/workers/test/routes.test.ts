import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES } from "#core/process-image-job";
import { createWorkerApp } from "#index";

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
});
