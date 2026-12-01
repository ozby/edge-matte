import type { ImageJob } from "#core/image-job";
import { deriveObjectKeys } from "#core/object-keys";
import type { ImageObjectStore } from "#ports";

export class R2ImageObjectStore implements ImageObjectStore {
  constructor(private readonly bucket: R2Bucket) {}

  async putOriginal(job: ImageJob, file: File): Promise<void> {
    await this.bucket.put(deriveObjectKeys(job.id).original, await file.arrayBuffer(), {
      httpMetadata: { contentType: file.type || "application/octet-stream" },
    });
  }

  async putProcessed(
    job: ImageJob,
    body: ReadableStream | Blob,
    contentType: string,
  ): Promise<void> {
    const buffer =
      body instanceof Blob ? await body.arrayBuffer() : await new Response(body).arrayBuffer();
    await this.bucket.put(deriveObjectKeys(job.id).processed, buffer, {
      httpMetadata: { contentType },
    });
  }

  private async getObjectResponse(key: string): Promise<Response | null> {
    const object = await this.bucket.get(key);
    if (!object) {
      return null;
    }
    const headers: Record<string, string> = {
      "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "cache-control": "no-store",
    };
    if (typeof object.httpEtag === "string" && object.httpEtag.length > 0) {
      headers.etag = object.httpEtag;
    }
    return new Response(object.body, { headers });
  }

  async getOriginal(id: string): Promise<Response | null> {
    return this.getObjectResponse(deriveObjectKeys(id).original);
  }

  async getProcessed(id: string): Promise<Response | null> {
    return this.getObjectResponse(deriveObjectKeys(id).processed);
  }

  async deleteAll(job: ImageJob): Promise<void> {
    const keys = deriveObjectKeys(job.id);
    await this.bucket.delete([keys.original, keys.processed]);
  }
}
