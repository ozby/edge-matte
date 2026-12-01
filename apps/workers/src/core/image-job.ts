import { deriveObjectKeys } from "./object-keys";

export type ImageJobStatus =
  | "validating"
  | "uploading"
  | "removing_background"
  | "flipping"
  | "ready"
  | "failed";

export interface ImageJob {
  id: string;
  status: ImageJobStatus;
  imageUrl: string;
  originalImageUrl: string;
  resultUrl: string;
  pollUrl: string;
  originalObjectKey: string;
  processedObjectKey: string;
  deleteTokenHash: string;
  errorCode: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatedImageJob {
  job: ImageJob;
  deleteToken: string;
}

export interface PublicImageJob {
  id: string;
  status: ImageJobStatus;
  imageUrl: string;
  originalImageUrl: string;
  resultUrl: string;
  pollUrl: string;
  errorCode: string | null;
  createdAt: string;
  updatedAt: string;
}

const textEncoder = new TextEncoder();

const toHex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

const hashToken = async (token: string): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", textEncoder.encode(token));
  return toHex(digest);
};

const constantTimeEqualBytes = (expected: Uint8Array, actual: Uint8Array): boolean => {
  const lengthMismatch = expected.byteLength ^ actual.byteLength;
  const compareTo = lengthMismatch === 0 ? expected : actual;
  let diff = lengthMismatch;
  for (let i = 0; i < actual.byteLength; i += 1) {
    diff |= (actual[i] ?? 0) ^ (compareTo[i] ?? 0);
  }
  return diff === 0;
};

const createId = (): string => `job_${crypto.randomUUID().replaceAll("-", "")}`;
const createDeleteToken = (): string => crypto.randomUUID().replaceAll("-", "");

export const verifyDeleteToken = async (expectedHash: string, token: string): Promise<boolean> => {
  const actualHash = await hashToken(token);
  return constantTimeEqualBytes(textEncoder.encode(expectedHash), textEncoder.encode(actualHash));
};

export const createImageJob = async ({
  id = createId(),
  appOrigin,
}: {
  id?: string;
  appOrigin: string;
}): Promise<CreatedImageJob> => {
  const now = new Date().toISOString();
  const deleteToken = createDeleteToken();
  const keys = deriveObjectKeys(id);
  return {
    job: {
      id,
      status: "validating",
      imageUrl: `${appOrigin}/i/${id}`,
      originalImageUrl: `${appOrigin}/i/${id}/original`,
      resultUrl: `${appOrigin}/r/${id}`,
      pollUrl: `${appOrigin}/api/jobs/${id}`,
      originalObjectKey: keys.original,
      processedObjectKey: keys.processed,
      deleteTokenHash: await hashToken(deleteToken),
      errorCode: null,
      createdAt: now,
      updatedAt: now,
    },
    deleteToken,
  };
};

export const toPublicImageJob = (job: ImageJob): PublicImageJob => ({
  id: job.id,
  status: job.status,
  imageUrl: job.imageUrl,
  originalImageUrl: job.originalImageUrl,
  resultUrl: job.resultUrl,
  pollUrl: job.pollUrl,
  errorCode: job.errorCode,
  createdAt: job.createdAt,
  updatedAt: job.updatedAt,
});
