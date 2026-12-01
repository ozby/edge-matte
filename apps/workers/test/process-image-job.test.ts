import { describe, expect, it } from "vitest";
import {
  createImageJob,
  toPublicImageJob,
  verifyDeleteToken,
  type ImageJob,
} from "#core/image-job";
import { deriveObjectKeys } from "#core/object-keys";
import {
  AppError,
  errorResponse,
  fileTooLargeError,
  imageNotFoundError,
  invalidDeleteTokenError,
  unsupportedMediaTypeError,
} from "#core/errors";
import { MAX_UPLOAD_BYTES, processImageJob } from "#core/process-image-job";
import type {
  BackgroundRemovalProvider,
  ImageObjectStore,
  ImageTransformer,
  JobRepository,
} from "#ports";

const PNG_BYTES = Uint8Array.of(
  0x89,
  0x50,
  0x4e,
  0x47,
  0x0d,
  0x0a,
  0x1a,
  0x0a,
  0x00,
  0x00,
  0x00,
  0x0d,
);

const JPEG_BYTES = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10);

const WEBP_BYTES = Uint8Array.of(
  0x52,
  0x49,
  0x46,
  0x46,
  0x24,
  0x00,
  0x00,
  0x00,
  0x57,
  0x45,
  0x42,
  0x50,
);

const RIFF_WAVE_BYTES = Uint8Array.of(
  0x52,
  0x49,
  0x46,
  0x46,
  0x24,
  0x00,
  0x00,
  0x00,
  0x57,
  0x41,
  0x56,
  0x45,
);

const createPngFile = (size = PNG_BYTES.length, type = "image/png"): File => {
  const bytes = new Uint8Array(Math.max(size, PNG_BYTES.length));
  bytes.set(PNG_BYTES);
  return new File([bytes], "test.png", { type });
};

class InMemoryJobRepository implements JobRepository {
  private readonly jobs = new Map<string, ImageJob>();
  readonly createStatuses: ImageJob["status"][] = [];
  readonly updateStatuses: ImageJob["status"][] = [];
  failOnReadyUpdate = false;
  failOnFailedUpdate = false;

  async create(job: ImageJob) {
    this.createStatuses.push(job.status);
    this.jobs.set(job.id, job);
  }

  async update(job: ImageJob) {
    this.updateStatuses.push(job.status);
    if (this.failOnReadyUpdate && job.status === "ready") {
      throw new Error("r2 metadata put timed out");
    }
    if (this.failOnFailedUpdate && job.status === "failed") {
      throw new Error("r2 failed-status metadata put failed");
    }
    this.jobs.set(job.id, job);
  }

  async get(id: string) {
    return this.jobs.get(id) ?? null;
  }

  async delete(id: string) {
    this.jobs.delete(id);
  }

  list(): ImageJob[] {
    return Array.from(this.jobs.values());
  }
}

class InMemoryObjectStore implements ImageObjectStore {
  private readonly objects = new Map<string, { body: Uint8Array; contentType: string }>();
  failOnPutProcessed = false;
  deleteAllCalls = 0;

  async putOriginal(job: ImageJob, file: File) {
    this.objects.set(job.originalObjectKey, {
      body: new Uint8Array(await file.arrayBuffer()),
      contentType: file.type,
    });
  }

  async putProcessed(job: ImageJob, body: ReadableStream | Blob, contentType: string) {
    if (this.failOnPutProcessed) {
      throw new Error("r2 processed put failed");
    }
    const blob = body instanceof Blob ? body : await new Response(body).blob();
    this.objects.set(job.processedObjectKey, {
      body: new Uint8Array(await blob.arrayBuffer()),
      contentType,
    });
  }

  private getObjectResponse(key: string) {
    const object = this.objects.get(key);
    if (!object) {
      return null;
    }
    return new Response(object.body, {
      headers: { "content-type": object.contentType },
    });
  }

  async getOriginal(id: string) {
    return this.getObjectResponse(deriveObjectKeys(id).original);
  }

  async getProcessed(id: string) {
    return this.getObjectResponse(deriveObjectKeys(id).processed);
  }

  async deleteAll(job: ImageJob) {
    this.deleteAllCalls += 1;
    this.objects.delete(job.originalObjectKey);
    this.objects.delete(job.processedObjectKey);
  }

  storedKeys(): string[] {
    return Array.from(this.objects.keys()).sort();
  }
}

describe("core pipeline", () => {
  it("derives object keys, redacts private fields, and verifies delete tokens in constant time", async () => {
    const id = "job_1234";
    expect(deriveObjectKeys(id)).toEqual({
      metadata: "jobs/job_1234.json",
      original: "images/job_1234/original",
      processed: "images/job_1234/processed",
    });

    const { job, deleteToken } = await createImageJob({
      id,
      appOrigin: "https://edge-matte.ozby.dev",
    });
    expect(await verifyDeleteToken(job.deleteTokenHash, deleteToken)).toBe(true);
    expect(await verifyDeleteToken(job.deleteTokenHash, `${deleteToken}x`)).toBe(false);
    expect(await verifyDeleteToken(job.deleteTokenHash, "")).toBe(false);
    expect(await verifyDeleteToken(job.deleteTokenHash.slice(0, 16), deleteToken)).toBe(false);
    expect(toPublicImageJob(job)).toMatchObject({
      id,
      status: "validating",
      pollUrl: "https://edge-matte.ozby.dev/api/jobs/job_1234",
      imageUrl: "https://edge-matte.ozby.dev/i/job_1234",
      originalImageUrl: "https://edge-matte.ozby.dev/i/job_1234/original",
      resultUrl: "https://edge-matte.ozby.dev/r/job_1234",
    });
  });

  it("maps errors to API-safe payloads", () => {
    const response = errorResponse(fileTooLargeError());
    expect(response.status).toBe(413);
    expect(response.body).toEqual({ error: { code: "file_too_large" } });
    expect(errorResponse(new AppError(500, "image_transform_failed")).body).toEqual({
      error: { code: "image_transform_failed" },
    });
    expect(errorResponse(imageNotFoundError()).status).toBe(404);
    expect(errorResponse(invalidDeleteTokenError()).status).toBe(401);
    expect(errorResponse(unsupportedMediaTypeError()).status).toBe(415);
  });

  it("enforces the 8 MiB upload contract", () => {
    expect(MAX_UPLOAD_BYTES).toBe(8 * 1024 * 1024);
  });

  it("executes upload -> background removal -> flip -> ready with exactly two metadata writes", async () => {
    const events: string[] = [];
    const repository = new InMemoryJobRepository();
    const objectStore = new InMemoryObjectStore();

    const origCreate = repository.create.bind(repository);
    repository.create = async (job) => {
      events.push(`meta:create:${job.status}`);
      await origCreate(job);
    };
    const origPutOriginal = objectStore.putOriginal.bind(objectStore);
    objectStore.putOriginal = async (job, file) => {
      events.push("blob:putOriginal");
      await origPutOriginal(job, file);
    };

    const provider: BackgroundRemovalProvider = {
      async removeBackground(input) {
        expect(input.type).toBe("image/png");
        events.push("provider:removeBackground");
        return new Blob([await input.arrayBuffer()], { type: "image/png" });
      },
    };

    const transformer: ImageTransformer = {
      async flipHorizontalAsPng(input) {
        events.push("transformer:flip");
        return new Blob([await input.arrayBuffer()], { type: "image/png" });
      },
    };

    const result = await processImageJob(
      { file: createPngFile(), appOrigin: "https://edge-matte.ozby.dev" },
      { repository, objectStore, provider, transformer },
    );

    expect(events).toEqual([
      "meta:create:uploading",
      "blob:putOriginal",
      "provider:removeBackground",
      "transformer:flip",
    ]);
    expect(repository.createStatuses).toEqual(["uploading"]);
    expect(repository.updateStatuses).toEqual(["ready"]);
    expect(result.job.status).toBe("ready");
    expect(result.job.errorCode).toBeNull();
    expect(typeof result.deleteToken).toBe("string");
    expect(result.deleteToken.length).toBeGreaterThan(0);
    expect(objectStore.storedKeys()).toEqual([
      result.job.originalObjectKey,
      result.job.processedObjectKey,
    ]);
  });

  it("accepts valid JPEG and WebP headers and rejects mismatched, RIFF-WAVE, empty-MIME, and truncated files", async () => {
    const repository = new InMemoryJobRepository();
    const objectStore = new InMemoryObjectStore();
    const provider: BackgroundRemovalProvider = {
      async removeBackground(input) {
        return new Blob([await input.arrayBuffer()], { type: "image/png" });
      },
    };
    const transformer: ImageTransformer = {
      async flipHorizontalAsPng(input) {
        return new Blob([await input.arrayBuffer()], { type: "image/png" });
      },
    };
    const deps = { repository, objectStore, provider, transformer };

    const jpegResult = await processImageJob(
      {
        file: new File([JPEG_BYTES], "photo.jpg", { type: "image/jpeg" }),
        appOrigin: "https://edge-matte.ozby.dev",
      },
      deps,
    );
    expect(jpegResult.job.status).toBe("ready");

    const webpResult = await processImageJob(
      {
        file: new File([WEBP_BYTES], "photo.webp", { type: "image/webp" }),
        appOrigin: "https://edge-matte.ozby.dev",
      },
      deps,
    );
    expect(webpResult.job.status).toBe("ready");

    const invalidFiles = [
      new File([JPEG_BYTES], "spoof.png", { type: "image/png" }),
      new File([PNG_BYTES], "spoof.jpg", { type: "image/jpeg" }),
      new File([RIFF_WAVE_BYTES], "audio.webp", { type: "image/webp" }),
      new File([PNG_BYTES], "empty-mime.png", { type: "" }),
      new File([PNG_BYTES], "octet.png", { type: "application/octet-stream" }),
      new File([PNG_BYTES], "param.png", { type: "image/png; charset=utf-8" }),
      new File([PNG_BYTES.slice(0, 4)], "trunc.png", { type: "image/png" }),
      new File([JPEG_BYTES.slice(0, 2)], "trunc.jpg", { type: "image/jpeg" }),
      new File([WEBP_BYTES.slice(0, 11)], "trunc.webp", { type: "image/webp" }),
    ];

    for (const badFile of invalidFiles) {
      await expect(
        processImageJob({ file: badFile, appOrigin: "https://edge-matte.ozby.dev" }, deps),
      ).rejects.toMatchObject({ code: "unsupported_media_type", status: 415 });
    }
  });

  it("fails loudly on provider deadline, cleans blobs, and preserves failed job metadata", async () => {
    const repository = new InMemoryJobRepository();
    const objectStore = new InMemoryObjectStore();

    const provider: BackgroundRemovalProvider = {
      async removeBackground(_input, signal) {
        return await new Promise<Blob>((_resolve, reject) => {
          signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
        });
      },
    };

    const transformer: ImageTransformer = {
      async flipHorizontalAsPng() {
        throw new Error("transform should not run after provider timeout");
      },
    };

    await expect(
      processImageJob(
        { file: createPngFile(), appOrigin: "https://edge-matte.ozby.dev" },
        {
          repository,
          objectStore,
          provider,
          transformer,
          backgroundRemovalDeadlineMs: 1,
        },
      ),
    ).rejects.toMatchObject({ code: "background_provider_failed", status: 502 });

    const [job] = repository.list();
    expect(job).toMatchObject({
      status: "failed",
      errorCode: "background_provider_failed",
    });
    expect(await repository.get(job!.id)).toMatchObject({ id: job!.id, status: "failed" });
    expect(objectStore.storedKeys()).toEqual([]);
  });

  it("cleans orphaned blobs but keeps failed metadata when transform or putProcessed fails", async () => {
    const repository = new InMemoryJobRepository();
    const objectStore = new InMemoryObjectStore();

    const provider: BackgroundRemovalProvider = {
      async removeBackground(input) {
        return new Blob([await input.arrayBuffer()], { type: "image/png" });
      },
    };

    const transformer: ImageTransformer = {
      async flipHorizontalAsPng() {
        throw new Error("transform exploded");
      },
    };

    await expect(
      processImageJob(
        { file: createPngFile(), appOrigin: "https://edge-matte.ozby.dev" },
        { repository, objectStore, provider, transformer },
      ),
    ).rejects.toThrow("transform exploded");

    const [job] = repository.list();
    expect(job).toMatchObject({
      status: "failed",
      errorCode: "image_transform_failed",
    });
    expect(await objectStore.getProcessed(job!.id)).toBeNull();
    expect(objectStore.storedKeys()).toEqual([]);

    const repo2 = new InMemoryJobRepository();
    const store2 = new InMemoryObjectStore();
    store2.failOnPutProcessed = true;

    await expect(
      processImageJob(
        { file: createPngFile(), appOrigin: "https://edge-matte.ozby.dev" },
        {
          repository: repo2,
          objectStore: store2,
          provider,
          transformer: {
            async flipHorizontalAsPng(input) {
              return new Blob([await input.arrayBuffer()], { type: "image/png" });
            },
          },
        },
      ),
    ).rejects.toThrow("r2 processed put failed");

    expect(repo2.list()[0]).toMatchObject({ status: "failed", errorCode: "storage_failed" });
    expect(store2.storedKeys()).toEqual([]);
  });

  it("preserves stored blobs if the terminal ready metadata update throws", async () => {
    const repository = new InMemoryJobRepository();
    repository.failOnReadyUpdate = true;
    const objectStore = new InMemoryObjectStore();

    const provider: BackgroundRemovalProvider = {
      async removeBackground(input) {
        return new Blob([await input.arrayBuffer()], { type: "image/png" });
      },
    };
    const transformer: ImageTransformer = {
      async flipHorizontalAsPng(input) {
        return new Blob([await input.arrayBuffer()], { type: "image/png" });
      },
    };

    await expect(
      processImageJob(
        { file: createPngFile(), appOrigin: "https://edge-matte.ozby.dev" },
        { repository, objectStore, provider, transformer },
      ),
    ).rejects.toMatchObject({ code: "storage_failed", status: 500 });

    expect(objectStore.deleteAllCalls).toBe(0);
    expect(objectStore.storedKeys()).toHaveLength(2);
    expect(repository.list()[0]).toMatchObject({ status: "uploading" });

    const repoFailedComp = new InMemoryJobRepository();
    repoFailedComp.failOnFailedUpdate = true;
    const storeFailedComp = new InMemoryObjectStore();
    await expect(
      processImageJob(
        { file: createPngFile(), appOrigin: "https://edge-matte.ozby.dev" },
        {
          repository: repoFailedComp,
          objectStore: storeFailedComp,
          provider: {
            async removeBackground() {
              throw new AppError(502, "background_provider_failed", "provider unavailable");
            },
          },
          transformer,
        },
      ),
    ).rejects.toMatchObject({ code: "background_provider_failed", status: 502 });
    expect(storeFailedComp.storedKeys()).toEqual([]);
  });

  it("rejects oversized uploads before any storage side effects", async () => {
    const repository = new InMemoryJobRepository();
    const objectStore = new InMemoryObjectStore();

    const provider: BackgroundRemovalProvider = {
      async removeBackground(input) {
        return input;
      },
    };

    const transformer: ImageTransformer = {
      async flipHorizontalAsPng(input) {
        return new Blob([await input.arrayBuffer()], { type: "image/png" });
      },
    };

    const exactBoundaryResult = await processImageJob(
      {
        file: createPngFile(MAX_UPLOAD_BYTES),
        appOrigin: "https://edge-matte.ozby.dev",
      },
      {
        repository: new InMemoryJobRepository(),
        objectStore: new InMemoryObjectStore(),
        provider,
        transformer,
      },
    );
    expect(exactBoundaryResult.job.status).toBe("ready");

    await expect(
      processImageJob(
        {
          file: createPngFile(MAX_UPLOAD_BYTES + 1),
          appOrigin: "https://edge-matte.ozby.dev",
        },
        { repository, objectStore, provider, transformer },
      ),
    ).rejects.toMatchObject({ code: "file_too_large", status: 413 });

    expect(repository.list()).toEqual([]);
    expect(objectStore.storedKeys()).toEqual([]);
  });
});
