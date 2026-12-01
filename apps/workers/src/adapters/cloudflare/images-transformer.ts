import { AppError } from "#core/errors";
import type { ImagesBinding } from "./images-binding";
import type { ImageTransformer } from "#ports";

export class CloudflareImagesTransformer implements ImageTransformer {
  constructor(private readonly images: ImagesBinding | null) {}

  async flipHorizontalAsPng(input: Blob): Promise<Blob> {
    try {
      if (!this.images) {
        throw new AppError(502, "image_transform_failed", "missing IMAGES binding");
      }
      const result = await this.images
        .input(input.stream())
        .transform({ flip: "h" })
        .output({ format: "image/png" });
      const response = await result.response();
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new AppError(
          502,
          "image_transform_failed",
          `images transform failed: ${response.status} ${body}`,
        );
      }
      return await response.blob();
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(502, "image_transform_failed", String(error));
    }
  }
}
