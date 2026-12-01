import { AppError } from "#core/errors";
import { cleanPngMatteEdges } from "./png-matte-edge-cleaner";
import type { ImagesBinding } from "./images-binding";
import type { BackgroundRemovalProvider } from "#ports";

export const MAX_SEGMENT_EDGE_PX = 2048;

const throwIfDeadlineAborted = (signal?: AbortSignal): void => {
  if (!signal?.aborted) {
    return;
  }
  if (signal.reason instanceof AppError) {
    throw signal.reason;
  }
  throw new AppError(502, "background_provider_failed", "background provider timed out");
};

export class CfImageSegmentProvider implements BackgroundRemovalProvider {
  constructor(private readonly images: ImagesBinding | null) {}

  async removeBackground(input: Blob, signal?: AbortSignal): Promise<Blob> {
    try {
      throwIfDeadlineAborted(signal);
      if (!this.images) {
        throw new AppError(502, "background_provider_failed", "missing IMAGES binding");
      }
      const response = await (
        await this.images
          .input(input.stream())
          .transform({
            segment: "foreground",
            width: MAX_SEGMENT_EDGE_PX,
            height: MAX_SEGMENT_EDGE_PX,
            fit: "scale-down",
          })
          .output({ format: "image/png" })
      ).response();

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new AppError(
          502,
          "background_provider_failed",
          `images segment failed: ${response.status} ${body}`,
        );
      }

      const cutout = await response.blob();
      throwIfDeadlineAborted(signal);
      return await cleanPngMatteEdges(cutout);
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(502, "background_provider_failed", String(error));
    }
  }
}
