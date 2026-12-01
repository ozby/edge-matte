import { describe, expect, it, vi } from "vitest";
import { CfImageSegmentProvider } from "#adapters/cloudflare/cf-image-segment-provider";
import type { ImagesBindingTransform } from "#adapters/cloudflare/images-binding";
import { CloudflareImagesTransformer } from "#adapters/cloudflare/images-transformer";
import { R2ImageObjectStore } from "#adapters/cloudflare/r2-image-object-store";
import { createImageJob } from "#core/image-job";

const PNG_BYTES = Uint8Array.of(0x89, 0x50, 0x4e, 0x47);

describe("worker adapter semantics", () => {
  it("fails loudly when the IMAGES binding is missing (background removal)", async () => {
    const provider = new CfImageSegmentProvider(null);

    await expect(
      provider.removeBackground(new Blob([PNG_BYTES], { type: "image/png" })),
    ).rejects.toMatchObject({
      code: "background_provider_failed",
      status: 502,
    });
  });

  it("fails loudly when the IMAGES binding is missing, non-OK, or throws (flip transform)", async () => {
    const transformer = new CloudflareImagesTransformer(null);

    await expect(
      transformer.flipHorizontalAsPng(new Blob([PNG_BYTES], { type: "image/png" })),
    ).rejects.toMatchObject({
      code: "image_transform_failed",
      status: 502,
    });

    const nonOkTransform: ImagesBindingTransform = {
      transform: () => nonOkTransform,
      output: async () => ({
        response: async () => new Response("bad flip", { status: 503 }),
      }),
    };
    const nonOkTransformer = new CloudflareImagesTransformer({ input: () => nonOkTransform });
    await expect(
      nonOkTransformer.flipHorizontalAsPng(new Blob([PNG_BYTES], { type: "image/png" })),
    ).rejects.toMatchObject({
      code: "image_transform_failed",
      status: 502,
    });

    const throwingTransform: ImagesBindingTransform = {
      transform: () => throwingTransform,
      output: async () => {
        throw new Error("images binding boom");
      },
    };
    const throwingTransformer = new CloudflareImagesTransformer({ input: () => throwingTransform });
    await expect(
      throwingTransformer.flipHorizontalAsPng(new Blob([PNG_BYTES], { type: "image/png" })),
    ).rejects.toMatchObject({
      code: "image_transform_failed",
      status: 502,
    });
  });

  it("batches R2 deleteAll calls and preserves etag with cache-control: no-store", async () => {
    const del = vi.fn<() => Promise<void>>(async () => undefined);
    const get = vi.fn<
      () => Promise<{
        body: ReadableStream<Uint8Array>;
        httpMetadata: { contentType: string };
        httpEtag: string;
      }>
    >(async () => ({
      body: new Blob([PNG_BYTES]).stream(),
      httpMetadata: { contentType: "image/png" },
      httpEtag: '"etag-123"',
    }));
    const store = new R2ImageObjectStore({
      get,
      delete: del,
      put: vi.fn<() => Promise<null>>(async () => null),
    } as unknown as R2Bucket);

    const { job } = await createImageJob({
      id: "job_batch_1",
      appOrigin: "https://edge-matte.ozby.dev",
    });

    const fetched = await store.getProcessed(job.id);
    expect(fetched?.headers.get("content-type")).toBe("image/png");
    expect(fetched?.headers.get("cache-control")).toBe("no-store");
    expect(fetched?.headers.get("etag")).toBe('"etag-123"');

    await store.deleteAll(job);
    expect(del).toHaveBeenCalledOnce();
    expect(del).toHaveBeenCalledWith([job.originalObjectKey, job.processedObjectKey]);
  });
});
