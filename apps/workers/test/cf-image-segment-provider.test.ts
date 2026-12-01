import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CfImageSegmentProvider,
  MAX_SEGMENT_EDGE_PX,
} from "#adapters/cloudflare/cf-image-segment-provider";
import type {
  ImagesBinding,
  ImagesBindingResult,
  ImagesBindingTransform,
  ImagesTransformOptions,
} from "#adapters/cloudflare/images-binding";
import { encodePngRgba } from "#adapters/cloudflare/png-matte-edge-cleaner";

const PNG_BYTES = Uint8Array.of(0x89, 0x50, 0x4e, 0x47);

const createValidPngBytes = async () =>
  new Uint8Array(
    await (
      await encodePngRgba({
        width: 1,
        height: 1,
        rgba: Uint8Array.of(0, 0, 255, 255),
      })
    ).arrayBuffer(),
  );

const createImagesBindingStub = async (cutoutBytes?: Uint8Array) => {
  const bytes = cutoutBytes ?? (await createValidPngBytes());
  const buffer = new Uint8Array(bytes).buffer as ArrayBuffer;
  const response = vi.fn<ImagesBindingResult["response"]>(
    async () =>
      new Response(new Blob([buffer]).stream(), {
        status: 200,
        headers: { "content-type": "image/png" },
      }),
  );
  const output = vi.fn<ImagesBindingTransform["output"]>(async () => ({ response }));
  const transform = vi.fn<ImagesBindingTransform["transform"]>(
    (_options: ImagesTransformOptions): ImagesBindingTransform => ({ transform, output }),
  );
  const input = vi.fn<ImagesBinding["input"]>(
    (_stream: ReadableStream): ImagesBindingTransform => ({ transform, output }),
  );
  const binding: ImagesBinding = { input };
  return {
    binding,
    input,
    transform,
    output,
    response,
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("CfImageSegmentProvider", () => {
  it("streams the upload through IMAGES with 2048px scale-down + foreground segment and returns the cleaned cutout", async () => {
    const cutoutBytes = await createValidPngBytes();
    const images = await createImagesBindingStub(cutoutBytes);
    const provider = new CfImageSegmentProvider(images.binding);
    const result = await provider.removeBackground(new Blob([PNG_BYTES], { type: "image/png" }));

    expect(new Uint8Array(await result.arrayBuffer())).toStrictEqual(cutoutBytes);
    expect(images.input).toHaveBeenCalledOnce();
    expect(images.transform).toHaveBeenCalledWith({
      segment: "foreground",
      width: MAX_SEGMENT_EDGE_PX,
      height: MAX_SEGMENT_EDGE_PX,
      fit: "scale-down",
    });
    expect(images.output).toHaveBeenCalledWith({ format: "image/png" });
    expect(images.response).toHaveBeenCalledOnce();
  });

  it("avoids starting IMAGES work when the deadline signal is already aborted", async () => {
    const images = await createImagesBindingStub();
    const provider = new CfImageSegmentProvider(images.binding);
    const controller = new AbortController();
    controller.abort();

    await expect(
      provider.removeBackground(new Blob([PNG_BYTES], { type: "image/png" }), controller.signal),
    ).rejects.toMatchObject({ code: "background_provider_failed", status: 502 });
    expect(images.input).not.toHaveBeenCalled();
  });

  it("converts JPEG and WebP inputs to PNG via IMAGES output format and interrupts stalled in-flight transforms on signal abort", async () => {
    const cutoutBytes = await createValidPngBytes();
    const images = await createImagesBindingStub(cutoutBytes);
    const provider = new CfImageSegmentProvider(images.binding);

    const jpegResult = await provider.removeBackground(
      new Blob([Uint8Array.of(0xff, 0xd8, 0xff)], { type: "image/jpeg" }),
    );
    expect(new Uint8Array(await jpegResult.arrayBuffer())).toStrictEqual(cutoutBytes);

    const webpResult = await provider.removeBackground(
      new Blob([Uint8Array.of(0x52, 0x49, 0x46, 0x46)], { type: "image/webp" }),
    );
    expect(new Uint8Array(await webpResult.arrayBuffer())).toStrictEqual(cutoutBytes);

    const stalledTransform: ImagesBindingTransform = {
      transform: () => stalledTransform,
      output: async () => ({
        response: () => new Promise<Response>(() => {}),
      }),
    };
    const stalledProvider = new CfImageSegmentProvider({
      input: () => stalledTransform,
    });
    const controller = new AbortController();
    const pending = stalledProvider.removeBackground(
      new Blob([PNG_BYTES], { type: "image/png" }),
      controller.signal,
    );
    controller.abort();

    await expect(pending).rejects.toMatchObject({
      code: "background_provider_failed",
      status: 502,
    });
  });

  it("maps an IMAGES binding failure or non-OK upstream response to 502 background_provider_failed", async () => {
    const failingTransform: ImagesBindingTransform = {
      transform: () => failingTransform,
      output: async () => {
        throw new Error("upstream boom");
      },
    };
    const failingProvider = new CfImageSegmentProvider({
      input: () => failingTransform,
    });

    await expect(
      failingProvider.removeBackground(new Blob([PNG_BYTES], { type: "image/png" })),
    ).rejects.toMatchObject({ code: "background_provider_failed", status: 502 });

    const nonOkTransform: ImagesBindingTransform = {
      transform: () => nonOkTransform,
      output: async () => ({
        response: async () => new Response("bad gateway", { status: 503 }),
      }),
    };
    const nonOkProvider = new CfImageSegmentProvider({
      input: () => nonOkTransform,
    });

    await expect(
      nonOkProvider.removeBackground(new Blob([PNG_BYTES], { type: "image/png" })),
    ).rejects.toMatchObject({ code: "background_provider_failed", status: 502 });
  });
});
