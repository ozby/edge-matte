const PNG_SIGNATURE = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const PNG_IHDR_SLICE_BYTES = 33;
const PNG_IHDR_DATA_BYTES = 13;
const COLOR_TYPE_RGB = 2;
const COLOR_TYPE_RGBA = 6;
const EDGE_ALPHA_CUTOFF = 128;
const BACKGROUND_DISTANCE_TOLERANCE = 96;

export const MAX_MATTE_CLEANUP_PIXELS = 4_194_304;

export interface DecodedPngRgba {
  width: number;
  height: number;
  rgba: Uint8Array;
}

interface ParsedPngIhdr {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  compression: number;
  filter: number;
  interlace: number;
}

interface PngChunk {
  type: string;
  data: Uint8Array;
}

const textDecoder = new TextDecoder("ascii");
const textEncoder = new TextEncoder();

const readUint32 = (bytes: Uint8Array, offset: number): number =>
  (((bytes[offset] ?? 0) << 24) |
    ((bytes[offset + 1] ?? 0) << 16) |
    ((bytes[offset + 2] ?? 0) << 8) |
    (bytes[offset + 3] ?? 0)) >>>
  0;

const writeUint32 = (bytes: Uint8Array, offset: number, value: number): void => {
  bytes[offset] = (value >>> 24) & 0xff;
  bytes[offset + 1] = (value >>> 16) & 0xff;
  bytes[offset + 2] = (value >>> 8) & 0xff;
  bytes[offset + 3] = value & 0xff;
};

const assertSignature = (bytes: Uint8Array): void => {
  if (bytes.byteLength < PNG_SIGNATURE.byteLength) {
    throw new Error("expected PNG signature");
  }
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) {
      throw new Error("expected PNG signature");
    }
  }
};

const parseIhdrFromPrefix = (prefix: Uint8Array): ParsedPngIhdr => {
  assertSignature(prefix);
  if (prefix.byteLength < PNG_IHDR_SLICE_BYTES) {
    throw new Error("truncated PNG IHDR");
  }
  const length = readUint32(prefix, 8);
  const type = textDecoder.decode(prefix.subarray(12, 16));
  if (length !== PNG_IHDR_DATA_BYTES || type !== "IHDR") {
    throw new Error("missing PNG IHDR");
  }
  const width = readUint32(prefix, 16);
  const height = readUint32(prefix, 20);
  if (width === 0 || height === 0) {
    throw new Error("invalid PNG dimensions");
  }
  const bitDepth = prefix[24] ?? 0;
  const colorType = prefix[25] ?? 0xff;
  const compression = prefix[26] ?? 0xff;
  const filter = prefix[27] ?? 0xff;
  const interlace = prefix[28] ?? 0xff;
  if (compression !== 0 || filter !== 0 || interlace > 1) {
    throw new Error("invalid PNG IHDR parameters");
  }
  return { width, height, bitDepth, colorType, compression, filter, interlace };
};

const isSupportedCleanupSubset = (ihdr: ParsedPngIhdr): boolean =>
  ihdr.bitDepth === 8 &&
  (ihdr.colorType === COLOR_TYPE_RGB || ihdr.colorType === COLOR_TYPE_RGBA) &&
  ihdr.compression === 0 &&
  ihdr.filter === 0 &&
  ihdr.interlace === 0 &&
  ihdr.width * ihdr.height <= MAX_MATTE_CLEANUP_PIXELS;

const parseChunks = (bytes: Uint8Array): PngChunk[] => {
  assertSignature(bytes);
  const chunks: PngChunk[] = [];
  let offset = PNG_SIGNATURE.length;
  let sawIend = false;
  while (offset + 12 <= bytes.length) {
    const length = readUint32(bytes, offset);
    const typeStart = offset + 4;
    const dataStart = typeStart + 4;
    const dataEnd = dataStart + length;
    const crcEnd = dataEnd + 4;
    if (crcEnd > bytes.length) {
      throw new Error("truncated PNG chunk");
    }
    const type = textDecoder.decode(bytes.subarray(typeStart, dataStart));
    chunks.push({ type, data: bytes.subarray(dataStart, dataEnd) });
    offset = crcEnd;
    if (type === "IEND") {
      sawIend = true;
      break;
    }
  }
  if (!sawIend) {
    throw new Error("missing PNG IEND");
  }
  return chunks;
};

const toArrayBuffer = (bytes: Uint8Array<ArrayBufferLike>): ArrayBuffer =>
  bytes.buffer instanceof ArrayBuffer &&
  bytes.byteOffset === 0 &&
  bytes.byteLength === bytes.buffer.byteLength
    ? bytes.buffer
    : (new Uint8Array(bytes).buffer as ArrayBuffer);

const extractIdatFromChunks = (chunks: readonly PngChunk[]): Uint8Array => {
  const idatChunks: Uint8Array[] = [];
  let totalBytes = 0;
  for (const chunk of chunks) {
    if (chunk.type !== "IDAT") continue;
    idatChunks.push(chunk.data);
    totalBytes += chunk.data.byteLength;
  }
  if (totalBytes === 0) {
    throw new Error("missing PNG IDAT");
  }
  const singleChunk = idatChunks[0];
  if (idatChunks.length === 1 && singleChunk) {
    return singleChunk;
  }
  const idat = new Uint8Array(totalBytes);
  let idatOffset = 0;
  for (const chunk of idatChunks) {
    idat.set(chunk, idatOffset);
    idatOffset += chunk.byteLength;
  }
  return idat;
};

export const extractIdatBytes = (bytes: Uint8Array): Uint8Array =>
  extractIdatFromChunks(parseChunks(bytes));

const inflateBounded = async (
  bytes: Uint8Array<ArrayBufferLike>,
  expectedByteLength: number,
): Promise<Uint8Array> => {
  const stream = new Blob([toArrayBuffer(bytes)])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"));
  const reader = stream.getReader();
  const output = new Uint8Array(expectedByteLength);
  let offset = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (offset + value.byteLength > expectedByteLength) {
        await reader.cancel().catch(() => undefined);
        throw new Error("PNG IDAT exceeds expected scanline byte length");
      }
      output.set(value, offset);
      offset += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  if (offset !== expectedByteLength) {
    throw new Error("truncated PNG scanline data");
  }
  return output;
};

const deflate = async (bytes: Uint8Array<ArrayBufferLike>): Promise<Uint8Array> => {
  const stream = new Blob([toArrayBuffer(bytes)])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
};

const paethPredictor = (left: number, above: number, upperLeft: number): number => {
  const estimate = left + above - upperLeft;
  const leftDistance = Math.abs(estimate - left);
  const aboveDistance = Math.abs(estimate - above);
  const upperLeftDistance = Math.abs(estimate - upperLeft);
  if (leftDistance <= aboveDistance && leftDistance <= upperLeftDistance) return left;
  if (aboveDistance <= upperLeftDistance) return above;
  return upperLeft;
};

const unfilterToRgba = (
  filtered: Uint8Array,
  width: number,
  height: number,
  channels: 3 | 4,
): Uint8Array => {
  const stride = width * channels;
  const rgba = new Uint8Array(width * height * 4);
  let priorRow = new Uint8Array(stride);
  let currentRow = new Uint8Array(stride);
  let inputOffset = 0;
  let rgbaOffset = 0;

  for (let row = 0; row < height; row += 1) {
    const filter = filtered[inputOffset];
    inputOffset += 1;

    for (let column = 0; column < stride; column += 1) {
      const value = filtered[inputOffset + column] ?? 0;
      const left = column >= channels ? (currentRow[column - channels] ?? 0) : 0;
      const above = priorRow[column] ?? 0;
      const upperLeft = column >= channels ? (priorRow[column - channels] ?? 0) : 0;
      switch (filter) {
        case 0:
          currentRow[column] = value;
          break;
        case 1:
          currentRow[column] = (value + left) & 0xff;
          break;
        case 2:
          currentRow[column] = (value + above) & 0xff;
          break;
        case 3:
          currentRow[column] = (value + ((left + above) >>> 1)) & 0xff;
          break;
        case 4:
          currentRow[column] = (value + paethPredictor(left, above, upperLeft)) & 0xff;
          break;
        default:
          throw new Error(`unsupported PNG filter ${filter}`);
      }
    }
    inputOffset += stride;

    for (let pixelOffset = 0; pixelOffset < stride; pixelOffset += channels) {
      rgba[rgbaOffset] = currentRow[pixelOffset] ?? 0;
      rgba[rgbaOffset + 1] = currentRow[pixelOffset + 1] ?? 0;
      rgba[rgbaOffset + 2] = currentRow[pixelOffset + 2] ?? 0;
      rgba[rgbaOffset + 3] = channels === 4 ? (currentRow[pixelOffset + 3] ?? 0) : 255;
      rgbaOffset += 4;
    }

    const swap = priorRow;
    priorRow = currentRow;
    currentRow = swap;
  }

  return rgba;
};

const decodePngRgbaWithIhdr = async (
  bytes: Uint8Array,
  ihdr: ParsedPngIhdr,
): Promise<DecodedPngRgba> => {
  if (ihdr.bitDepth !== 8 || ihdr.interlace !== 0) {
    throw new Error("unsupported PNG encoding");
  }
  if (ihdr.colorType !== COLOR_TYPE_RGB && ihdr.colorType !== COLOR_TYPE_RGBA) {
    throw new Error(`unsupported PNG color type ${ihdr.colorType}`);
  }
  if (ihdr.width * ihdr.height > MAX_MATTE_CLEANUP_PIXELS) {
    throw new Error("PNG dimensions exceed maximum decode budget");
  }

  const chunks = parseChunks(bytes);
  const idat = extractIdatFromChunks(chunks);

  const channels: 3 | 4 = ihdr.colorType === COLOR_TYPE_RGBA ? 4 : 3;
  const expectedScanlineBytes = ihdr.height * (1 + ihdr.width * channels);
  const filtered = await inflateBounded(idat, expectedScanlineBytes);
  const rgba = unfilterToRgba(filtered, ihdr.width, ihdr.height, channels);
  return { width: ihdr.width, height: ihdr.height, rgba };
};

export const ihdrParser = { parse: parseIhdrFromPrefix };

export const decodePngRgba = async (input: Blob): Promise<DecodedPngRgba> => {
  const bytes = new Uint8Array(await input.arrayBuffer());
  const ihdr = ihdrParser.parse(bytes);
  return decodePngRgbaWithIhdr(bytes, ihdr);
};

let crcTable: Uint32Array | null = null;

const getCrcTable = (): Uint32Array => {
  if (crcTable) return crcTable;
  crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) === 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[i] = c >>> 0;
  }
  return crcTable;
};

const crc32 = (parts: Uint8Array<ArrayBufferLike>[]): number => {
  const table = getCrcTable();
  let crc = 0xffffffff;
  for (const part of parts) {
    for (const byte of part) {
      crc = table[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const makeChunk = (
  type: string,
  data: Uint8Array<ArrayBufferLike> = new Uint8Array(),
): Uint8Array => {
  const typeBytes = textEncoder.encode(type);
  const chunk = new Uint8Array(12 + data.length);
  writeUint32(chunk, 0, data.length);
  chunk.set(typeBytes, 4);
  chunk.set(data, 8);
  writeUint32(chunk, 8 + data.length, crc32([typeBytes, data]));
  return chunk;
};

export const encodePngRgba = async ({ width, height, rgba }: DecodedPngRgba): Promise<Blob> => {
  const rowBytes = width * 4;
  const scanlineStride = 1 + rowBytes;
  const scanlines = new Uint8Array(height * scanlineStride);
  for (let row = 0; row < height; row += 1) {
    const scanlineOffset = row * scanlineStride;
    scanlines[scanlineOffset] = 0;
    scanlines.set(rgba.subarray(row * rowBytes, (row + 1) * rowBytes), scanlineOffset + 1);
  }

  const ihdr = new Uint8Array(PNG_IHDR_DATA_BYTES);
  writeUint32(ihdr, 0, width);
  writeUint32(ihdr, 4, height);
  ihdr[8] = 8;
  ihdr[9] = COLOR_TYPE_RGBA;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return new Blob(
    [
      toArrayBuffer(PNG_SIGNATURE),
      toArrayBuffer(makeChunk("IHDR", ihdr)),
      toArrayBuffer(makeChunk("IDAT", await deflate(scanlines))),
      toArrayBuffer(makeChunk("IEND")),
    ],
    { type: "image/png" },
  );
};

const colorDistance = (
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number => Math.abs(r1 - r2) + Math.abs(g1 - g2) + Math.abs(b1 - b2);

const QUANTIZED_BUCKET_COUNT = 4096;

export const dominantLowAlphaColor = (rgba: Uint8Array): [number, number, number] | null => {
  const counts = new Uint32Array(QUANTIZED_BUCKET_COUNT);
  const firstColor = new Int32Array(QUANTIZED_BUCKET_COUNT).fill(-1);
  const seenOrder = new Uint16Array(QUANTIZED_BUCKET_COUNT);
  let seenCount = 0;

  for (let index = 0; index < rgba.length; index += 4) {
    const alpha = rgba[index + 3] ?? 0;
    if (alpha === 0 || alpha > EDGE_ALPHA_CUTOFF) continue;
    const r = rgba[index] ?? 0;
    const g = rgba[index + 1] ?? 0;
    const b = rgba[index + 2] ?? 0;
    const bucket = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    if (firstColor[bucket] === -1) {
      firstColor[bucket] = (r << 16) | (g << 8) | b;
      seenOrder[seenCount] = bucket;
      seenCount += 1;
    }
    counts[bucket] = (counts[bucket] ?? 0) + 1;
  }

  if (seenCount === 0) {
    return null;
  }

  let bestBucket = seenOrder[0] ?? 0;
  let bestCount = counts[bestBucket] ?? 0;
  for (let i = 1; i < seenCount; i += 1) {
    const bucket = seenOrder[i] ?? 0;
    const count = counts[bucket] ?? 0;
    if (count > bestCount) {
      bestBucket = bucket;
      bestCount = count;
    }
  }

  const packed = firstColor[bestBucket] ?? 0;
  return [(packed >>> 16) & 0xff, (packed >>> 8) & 0xff, packed & 0xff];
};

export const cleanPngMatteEdges = async (input: Blob): Promise<Blob> => {
  const prefix = new Uint8Array(await input.slice(0, PNG_IHDR_SLICE_BYTES).arrayBuffer());
  const ihdr = ihdrParser.parse(prefix);
  if (!isSupportedCleanupSubset(ihdr)) {
    return input;
  }

  const bytes = new Uint8Array(await input.arrayBuffer());
  const decoded = await decodePngRgbaWithIhdr(bytes, ihdr);
  const background = dominantLowAlphaColor(decoded.rgba);
  let changed = false;

  for (let index = 0; index < decoded.rgba.length; index += 4) {
    const alpha = decoded.rgba[index + 3] ?? 0;
    if (alpha === 0) {
      if (
        decoded.rgba[index] !== 0 ||
        decoded.rgba[index + 1] !== 0 ||
        decoded.rgba[index + 2] !== 0
      ) {
        decoded.rgba[index] = 0;
        decoded.rgba[index + 1] = 0;
        decoded.rgba[index + 2] = 0;
        changed = true;
      }
      continue;
    }

    if (!background || alpha > EDGE_ALPHA_CUTOFF) continue;
    const distance = colorDistance(
      decoded.rgba[index] ?? 0,
      decoded.rgba[index + 1] ?? 0,
      decoded.rgba[index + 2] ?? 0,
      background[0],
      background[1],
      background[2],
    );
    if (distance <= BACKGROUND_DISTANCE_TOLERANCE) {
      decoded.rgba[index] = 0;
      decoded.rgba[index + 1] = 0;
      decoded.rgba[index + 2] = 0;
      decoded.rgba[index + 3] = 0;
      changed = true;
    }
  }

  return changed ? encodePngRgba(decoded) : input;
};
