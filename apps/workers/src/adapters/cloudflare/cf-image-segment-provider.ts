import { AppError } from "#core/errors";
import { cleanPngMatteEdges } from "./png-matte-edge-cleaner";
import type { ImagesBinding } from "./images-binding";
import type { BackgroundRemovalProvider } from "#ports";

export const MAX_SEGMENT_EDGE_PX = 2048;

const deadlineAbortError = (signal: AbortSignal): AppError =>
  signal.reason instanceof AppError
    ? signal.reason
    : new AppError(502, "background_provider_failed", "background provider timed out");

const throwIfDeadlineAborted = (signal?: AbortSignal): void => {
  if (!signal?.aborted) {
    return;
  }
  throw deadlineAbortError(signal);
};

const raceWithDeadlineSignal = async <T>(
  operation: Promise<T>,
  signal?: AbortSignal,
): Promise<T> => {
  throwIfDeadlineAborted(signal);
  if (!signal) {
    return await operation;
  }
  let onAbort: (() => void) | undefined;
  const abortPromise = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(deadlineAbortError(signal));
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([operation, abortPromise]);
  } finally {
    if (onAbort) {
      signal.removeEventListener("abort", onAbort);
    }
  }
};

export class CfImageSegmentProvider implements BackgroundRemovalProvider {
  constructor(private readonly images: ImagesBinding | null) {}

  async removeBackground(input: Blob, signal?: AbortSignal): Promise<Blob> {
    try {
      throwIfDeadlineAborted(signal);
      if (!this.images) {
        throw new AppError(502, "background_provider_failed", "missing IMAGES binding");
      }
      const images = this.images;
      const response = await raceWithDeadlineSignal(
        (async () =>
          await (
            await images
              .input(input.stream())
              .transform({
                segment: "foreground",
                width: MAX_SEGMENT_EDGE_PX,
                height: MAX_SEGMENT_EDGE_PX,
                fit: "scale-down",
              })
              .output({ format: "image/png" })
          ).response())(),
        signal,
      );

      if (!response.ok) {
        const body = await raceWithDeadlineSignal(response.text(), signal).catch(() => "");
        throw new AppError(
          502,
          "background_provider_failed",
          `images segment failed: ${response.status} ${body}`,
        );
      }

      const cutout = await raceWithDeadlineSignal(response.blob(), signal);
      return await raceWithDeadlineSignal(cleanPngMatteEdges(cutout), signal);
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(502, "background_provider_failed", String(error));
    }
  }
}
