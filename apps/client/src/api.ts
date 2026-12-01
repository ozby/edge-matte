import { errorCodeToMessage } from "./format";
import type { CreateJobResponse, ErrorCode, PublicImageJob } from "./types";

const parseError = async (response: Response): Promise<string> => {
  try {
    const body = (await response.json()) as { error?: { code?: ErrorCode } };
    return errorCodeToMessage(body.error?.code ?? null);
  } catch {
    return errorCodeToMessage(null);
  }
};

export const TURNSTILE_TOKEN_FIELD = "cf-turnstile-response";

export interface CreateJobOptions {
  turnstileToken?: string | null;
}

export const createJob = async (
  file: File,
  options: CreateJobOptions = {},
): Promise<CreateJobResponse> => {
  const form = new FormData();
  form.set("file", file);
  if (options.turnstileToken) {
    form.set(TURNSTILE_TOKEN_FIELD, options.turnstileToken);
  }
  const response = await fetch("/api/jobs", { method: "POST", body: form });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as CreateJobResponse;
};

export const fetchJob = async (id: string): Promise<PublicImageJob> => {
  const response = await fetch(`/api/jobs/${encodeURIComponent(id)}`);
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as PublicImageJob;
};

export const deleteJob = async (id: string, deleteToken: string): Promise<void> => {
  const response = await fetch(`/api/jobs/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ deleteToken }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
};

export interface PollOptions {
  intervalMs?: number;
  maxAttempts?: number;
  onAttempt?: (attempt: number, maxAttempts: number) => void;
}

const waitForPollInterval = async (intervalMs: number): Promise<void> => {
  const signal = AbortSignal.timeout(intervalMs);
  await new Promise<void>((resolve) => {
    signal.addEventListener("abort", () => resolve(), { once: true });
  });
};

export const pollJobUntilTerminal = async (
  id: string,
  options: PollOptions = {},
): Promise<PublicImageJob> => {
  const intervalMs = options.intervalMs ?? 250;
  const maxAttempts = options.maxAttempts ?? 40;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    options.onAttempt?.(attempt, maxAttempts);
    const job = await fetchJob(id);
    if (job.status === "ready" || job.status === "failed") {
      return job;
    }
    await waitForPollInterval(intervalMs);
  }
  throw new Error("Processing is taking longer than expected. Try again.");
};
