import { AppError, fileTooLargeError, unsupportedMediaTypeError } from "./errors";
import { createImageJob, type ImageJob } from "./image-job";
import type {
  BackgroundRemovalProvider,
  ImageObjectStore,
  ImageTransformer,
  JobRepository,
} from "#ports";

export interface ProcessImageJobCommand {
  file: File;
  appOrigin: string;
}

export interface ProcessImageJobDeps {
  repository: JobRepository;
  objectStore: ImageObjectStore;
  provider: BackgroundRemovalProvider;
  transformer: ImageTransformer;
  backgroundRemovalDeadlineMs?: number;
}

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const BACKGROUND_REMOVAL_DEADLINE_MS = 10_000;

const PNG_MAGIC = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const JPEG_MAGIC = Uint8Array.of(0xff, 0xd8, 0xff);
const RIFF_MAGIC = Uint8Array.of(0x52, 0x49, 0x46, 0x46);
const WEBP_MAGIC = Uint8Array.of(0x57, 0x45, 0x42, 0x50);

const hasPrefixAt = (bytes: Uint8Array, prefix: Uint8Array, offset = 0): boolean => {
  if (bytes.byteLength < offset + prefix.byteLength) {
    return false;
  }
  for (let i = 0; i < prefix.byteLength; i += 1) {
    if (bytes[offset + i] !== prefix[i]) {
      return false;
    }
  }
  return true;
};

const matchesDeclaredMimeMagic = (mimeType: string, header: Uint8Array): boolean => {
  switch (mimeType) {
    case "image/png":
      return hasPrefixAt(header, PNG_MAGIC);
    case "image/jpeg":
      return hasPrefixAt(header, JPEG_MAGIC);
    case "image/webp":
      return hasPrefixAt(header, RIFF_MAGIC, 0) && hasPrefixAt(header, WEBP_MAGIC, 8);
    default:
      return false;
  }
};

const assertSupportedFile = async (file: File): Promise<void> => {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw fileTooLargeError();
  }
  if (file.type !== "image/png" && file.type !== "image/jpeg" && file.type !== "image/webp") {
    throw unsupportedMediaTypeError();
  }
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!matchesDeclaredMimeMagic(file.type, header)) {
    throw unsupportedMediaTypeError();
  }
};

const withStatus = (
  job: ImageJob,
  status: ImageJob["status"],
  errorCode: string | null = null,
): ImageJob => ({
  ...job,
  status,
  errorCode,
  updatedAt: new Date().toISOString(),
});

const removeBackgroundWithDeadline = async (
  file: File,
  provider: BackgroundRemovalProvider,
  deadlineMs: number,
): Promise<Blob> => {
  const controller = new AbortController();
  const deadlineError = new AppError(
    502,
    "background_provider_failed",
    "background provider timed out",
  );
  const timeoutId = setTimeout(() => controller.abort(deadlineError), deadlineMs);

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    controller.signal.addEventListener(
      "abort",
      () => reject(controller.signal.reason ?? deadlineError),
      { once: true },
    );
  });

  try {
    return await Promise.race([provider.removeBackground(file, controller.signal), timeoutPromise]);
  } finally {
    clearTimeout(timeoutId);
  }
};

export interface ProcessImageJobResult {
  job: ImageJob;
  deleteToken: string;
}

export const processImageJob = async (
  command: ProcessImageJobCommand,
  deps: ProcessImageJobDeps,
): Promise<ProcessImageJobResult> => {
  await assertSupportedFile(command.file);
  const { job: initialJob, deleteToken } = await createImageJob({ appOrigin: command.appOrigin });
  let job = withStatus(initialJob, "uploading");
  await deps.repository.create(job);

  let activeOperation: "storage" | "removing_background" | "flipping" = "storage";
  let originalUploaded = false;
  let readyCommitEntered = false;

  try {
    await deps.objectStore.putOriginal(job, command.file);
    originalUploaded = true;

    activeOperation = "removing_background";
    const cutout = await removeBackgroundWithDeadline(
      command.file,
      deps.provider,
      deps.backgroundRemovalDeadlineMs ?? BACKGROUND_REMOVAL_DEADLINE_MS,
    );

    activeOperation = "flipping";
    const transformed = await deps.transformer.flipHorizontalAsPng(cutout);

    activeOperation = "storage";
    await deps.objectStore.putProcessed(job, transformed, "image/png");

    readyCommitEntered = true;
    job = withStatus(job, "ready");
    await deps.repository.update(job);
    return { job, deleteToken };
  } catch (error) {
    if (readyCommitEntered) {
      throw error instanceof AppError
        ? error
        : new AppError(500, "storage_failed", "failed to commit ready job metadata");
    }

    const code =
      error instanceof AppError
        ? error.code
        : activeOperation === "flipping"
          ? "image_transform_failed"
          : activeOperation === "removing_background"
            ? "background_provider_failed"
            : "storage_failed";
    job = withStatus(job, "failed", code);
    await deps.repository.update(job).catch(() => undefined);

    if (originalUploaded) {
      await deps.objectStore.deleteAll(job).catch(() => undefined);
    }

    throw error;
  }
};
