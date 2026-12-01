import { describe, expect, it, vi } from "vitest";
import {
  MAX_MATTE_CLEANUP_PIXELS,
  cleanPngMatteEdges,
  decodePngRgba,
  dominantLowAlphaColor,
  encodePngRgba,
  extractIdatBytes,
  ihdrParser,
} from "#adapters/cloudflare/png-matte-edge-cleaner";

const PNG_SIG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const textEncoder = new TextEncoder();

const writeUint32 = (bytes: Uint8Array, offset: number, value: number): void => {
  bytes[offset] = (value >>> 24) & 0xff;
  bytes[offset + 1] = (value >>> 16) & 0xff;
  bytes[offset + 2] = (value >>> 8) & 0xff;
  bytes[offset + 3] = value & 0xff;
};

const makeChunk = (type: string, data: Uint8Array = new Uint8Array()): Uint8Array => {
  const typeBytes = textEncoder.encode(type);
  const chunk = new Uint8Array(12 + data.length);
  writeUint32(chunk, 0, data.length);
  chunk.set(typeBytes, 4);
  chunk.set(data, 8);
  return chunk;
};

const deflateBytes = async (raw: Uint8Array): Promise<Uint8Array> => {
  const buffer = new Uint8Array(raw).buffer as ArrayBuffer;
  const stream = new Blob([buffer]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
};

const paeth = (a: number, b: number, c: number): number => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
};

const buildCustomPng = async ({
  width,
  height,
  bitDepth = 8,
  colorType = 6,
  interlace = 0,
  scanlines,
  omitIend = false,
}: {
  width: number;
  height: number;
  bitDepth?: number;
  colorType?: number;
  interlace?: number;
  scanlines: Uint8Array;
  omitIend?: boolean;
}): Promise<Blob> => {
  const ihdr = new Uint8Array(13);
  writeUint32(ihdr, 0, width);
  writeUint32(ihdr, 4, height);
  ihdr[8] = bitDepth;
  ihdr[9] = colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = interlace;

  const compressed = await deflateBytes(scanlines);
  const parts: ArrayBuffer[] = [
    new Uint8Array(PNG_SIG).buffer as ArrayBuffer,
    new Uint8Array(makeChunk("IHDR", ihdr)).buffer as ArrayBuffer,
    new Uint8Array(makeChunk("IDAT", compressed)).buffer as ArrayBuffer,
  ];
  if (!omitIend) {
    parts.push(new Uint8Array(makeChunk("IEND")).buffer as ArrayBuffer);
  }
  return new Blob(parts, { type: "image/png" });
};

const encodeWithFilter = async (
  width: number,
  height: number,
  rgba: Uint8Array,
  filterType: 0 | 1 | 2 | 3 | 4,
): Promise<Blob> => {
  const stride = width * 4;
  const scanlines = new Uint8Array(height * (1 + stride));
  for (let row = 0; row < height; row += 1) {
    const rowOut = row * (1 + stride);
    scanlines[rowOut] = filterType;
    for (let col = 0; col < stride; col += 1) {
      const raw = rgba[row * stride + col] ?? 0;
      const left = col >= 4 ? (rgba[row * stride + col - 4] ?? 0) : 0;
      const above = row > 0 ? (rgba[(row - 1) * stride + col] ?? 0) : 0;
      const upperLeft = row > 0 && col >= 4 ? (rgba[(row - 1) * stride + col - 4] ?? 0) : 0;
      let filtered = raw;
      if (filterType === 1) filtered = (raw - left) & 0xff;
      if (filterType === 2) filtered = (raw - above) & 0xff;
      if (filterType === 3) filtered = (raw - ((left + above) >>> 1)) & 0xff;
      if (filterType === 4) filtered = (raw - paeth(left, above, upperLeft)) & 0xff;
      scanlines[rowOut + 1 + col] = filtered;
    }
  }
  return buildCustomPng({ width, height, scanlines });
};

const pixel = (rgba: Uint8Array, index: number) => Array.from(rgba.slice(index * 4, index * 4 + 4));

describe("PNG matte edge cleaner", () => {
  it("removes low-alpha source-background color while preserving foreground pixels", async () => {
    const input = await encodePngRgba({
      width: 4,
      height: 1,
      rgba: Uint8Array.of(0, 0, 255, 255, 255, 0, 0, 96, 0, 0, 255, 96, 255, 0, 0, 255),
    });

    const cleaned = await cleanPngMatteEdges(input);
    const { rgba } = await decodePngRgba(cleaned);

    expect(pixel(rgba, 0)).toEqual([0, 0, 255, 255]);
    expect(pixel(rgba, 1)).toEqual([0, 0, 0, 0]);
    expect(pixel(rgba, 2)).toEqual([0, 0, 255, 96]);
    expect(pixel(rgba, 3)).toEqual([255, 0, 0, 255]);
  });

  it.each([0, 1, 2, 3, 4] as const)(
    "decodes byte-exact RGBA pixels across PNG filter type %i",
    async (filterType) => {
      const expected = Uint8Array.of(
        10,
        20,
        30,
        255,
        140,
        50,
        200,
        180,
        250,
        100,
        15,
        64,
        5,
        220,
        90,
        255,
        88,
        12,
        199,
        128,
        210,
        211,
        212,
        0,
      );
      const encoded = await encodeWithFilter(3, 2, expected, filterType);
      const decoded = await decodePngRgba(encoded);
      expect(decoded.width).toBe(3);
      expect(decoded.height).toBe(2);
      expect(decoded.rgba).toStrictEqual(expected);
    },
  );

  it("decodes 8-bit RGB (colorType=2) with opaque alpha=255 and processes exact 4,194,304-pixel boundary PNGs", async () => {
    const scanlines = Uint8Array.of(0, 12, 34, 56, 78, 90, 123);
    const rgbPng = await buildCustomPng({ width: 2, height: 1, colorType: 2, scanlines });
    const decoded = await decodePngRgba(rgbPng);
    expect(decoded.width).toBe(2);
    expect(decoded.height).toBe(1);
    expect(decoded.rgba).toStrictEqual(Uint8Array.of(12, 34, 56, 255, 78, 90, 123, 255));

    const exactCapWidth = 2048;
    const exactCapHeight = 2048;
    const exactCapScanlines = new Uint8Array(exactCapHeight * (1 + exactCapWidth * 3));
    const exactCapPng = await buildCustomPng({
      width: exactCapWidth,
      height: exactCapHeight,
      colorType: 2,
      scanlines: exactCapScanlines,
    });
    const exactDecoded = await decodePngRgba(exactCapPng);
    expect(exactDecoded.width * exactDecoded.height).toBe(MAX_MATTE_CLEANUP_PIXELS);
    expect(exactDecoded.width).toBe(2048);
    expect(exactDecoded.height).toBe(2048);
  });

  it("returns byte-identical input without full-blob buffering when valid IHDR is >4 MP, 16-bit, palette, or interlaced", async () => {
    expect(MAX_MATTE_CLEANUP_PIXELS).toBe(4_194_304);

    const oversizedHeaderPng = await buildCustomPng({
      width: 2049,
      height: 2048,
      scanlines: Uint8Array.of(0),
    });
    const prefixBuffer = new Uint8Array(await oversizedHeaderPng.slice(0, 33).arrayBuffer())
      .buffer as ArrayBuffer;
    class HeaderOnlySpyBlob extends Blob {
      override arrayBuffer(): Promise<ArrayBuffer> {
        return Promise.reject(new Error("must not buffer full >4 MP blob"));
      }
    }
    const unbufferedSpyBlob = new HeaderOnlySpyBlob([prefixBuffer], { type: "image/png" });

    const bypassedOversized = await cleanPngMatteEdges(unbufferedSpyBlob);
    expect(bypassedOversized).toBe(unbufferedSpyBlob);

    const sixteenBit = await buildCustomPng({
      width: 1,
      height: 1,
      bitDepth: 16,
      colorType: 6,
      scanlines: new Uint8Array(9),
    });
    expect(await cleanPngMatteEdges(sixteenBit)).toBe(sixteenBit);

    const interlaced = await buildCustomPng({
      width: 1,
      height: 1,
      bitDepth: 8,
      colorType: 6,
      interlace: 1,
      scanlines: new Uint8Array(5),
    });
    expect(await cleanPngMatteEdges(interlaced)).toBe(interlaced);

    const palette = await buildCustomPng({
      width: 1,
      height: 1,
      bitDepth: 8,
      colorType: 3,
      scanlines: new Uint8Array(2),
    });
    expect(await cleanPngMatteEdges(palette)).toBe(palette);
  });

  it("rejects zero-dimension, truncated, missing-IEND, and oversized-IDAT PNGs", async () => {
    await expect(cleanPngMatteEdges(new Blob([PNG_SIG], { type: "image/png" }))).rejects.toThrow(
      /truncated PNG IHDR/u,
    );

    const zeroDim = await buildCustomPng({ width: 0, height: 4, scanlines: Uint8Array.of(0) });
    await expect(cleanPngMatteEdges(zeroDim)).rejects.toThrow(/invalid PNG dimensions/u);

    const missingIend = await buildCustomPng({
      width: 1,
      height: 1,
      scanlines: Uint8Array.of(0, 1, 2, 3, 4),
      omitIend: true,
    });
    await expect(cleanPngMatteEdges(missingIend)).rejects.toThrow(/missing PNG IEND/u);

    const oversizedIdat = await buildCustomPng({
      width: 1,
      height: 1,
      scanlines: new Uint8Array(1024),
    });
    await expect(cleanPngMatteEdges(oversizedIdat)).rejects.toThrow(
      /exceeds expected scanline byte length/u,
    );
  });

  it("preserves exact quantized dominant color across >255 counts, ties, #000000 black, and fully opaque inputs", async () => {
    const over255 = new Uint8Array(300 * 4);
    for (let i = 0; i < 300; i += 1) {
      over255.set([10, 20, 30, 64], i * 4);
    }
    expect(dominantLowAlphaColor(over255)).toEqual([10, 20, 30]);

    const tieOrderA = Uint8Array.of(0, 0, 0, 64, 240, 240, 240, 64);
    expect(dominantLowAlphaColor(tieOrderA)).toEqual([0, 0, 0]);

    const tieOrderB = Uint8Array.of(240, 240, 240, 64, 0, 0, 0, 64);
    expect(dominantLowAlphaColor(tieOrderB)).toEqual([240, 240, 240]);

    const opaqueOnly = Uint8Array.of(12, 34, 56, 255, 78, 90, 123, 255);
    expect(dominantLowAlphaColor(opaqueOnly)).toBeNull();

    const opaquePng = await encodePngRgba({ width: 2, height: 1, rgba: opaqueOnly });
    expect(await cleanPngMatteEdges(opaquePng)).toBe(opaquePng);
  });

  it("avoids copying single-IDAT slices while concatenating multi-IDAT chunks", async () => {
    const singleIdatPng = await encodePngRgba({
      width: 1,
      height: 1,
      rgba: Uint8Array.of(10, 20, 30, 255),
    });
    const singleBytes = new Uint8Array(await singleIdatPng.arrayBuffer());
    const singleIdat = extractIdatBytes(singleBytes);
    expect(singleIdat.buffer).toBe(singleBytes.buffer);
    expect(singleIdat.byteLength).toBeGreaterThan(0);

    const ihdr = new Uint8Array(13);
    writeUint32(ihdr, 0, 1);
    writeUint32(ihdr, 4, 1);
    ihdr[8] = 8;
    ihdr[9] = 6;
    const partA = singleIdat.subarray(0, Math.floor(singleIdat.length / 2));
    const partB = singleIdat.subarray(Math.floor(singleIdat.length / 2));
    const multiIdatPng = new Uint8Array(
      PNG_SIG.length + 25 + (12 + partA.length) + (12 + partB.length) + 12,
    );
    let offset = 0;
    for (const chunk of [
      PNG_SIG,
      makeChunk("IHDR", ihdr),
      makeChunk("IDAT", partA),
      makeChunk("IDAT", partB),
      makeChunk("IEND"),
    ]) {
      multiIdatPng.set(chunk, offset);
      offset += chunk.length;
    }

    const combined = extractIdatBytes(multiIdatPng);
    expect(combined).toStrictEqual(singleIdat);
  });

  it("parses IHDR once per cleanPngMatteEdges and decodePngRgba call", async () => {
    const png = await encodePngRgba({
      width: 2,
      height: 1,
      rgba: Uint8Array.of(255, 255, 255, 40, 10, 20, 30, 255),
    });

    const parseSpy = vi.spyOn(ihdrParser, "parse");
    try {
      await cleanPngMatteEdges(png);
      expect(parseSpy).toHaveBeenCalledTimes(1);

      parseSpy.mockClear();
      await decodePngRgba(png);
      expect(parseSpy).toHaveBeenCalledTimes(1);

      parseSpy.mockClear();
      await expect(
        cleanPngMatteEdges(new Blob(["not png"], { type: "image/png" })),
      ).rejects.toThrow(/expected PNG signature/u);
      expect(parseSpy).toHaveBeenCalledTimes(1);
    } finally {
      parseSpy.mockRestore();
    }
  });
});
