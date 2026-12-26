import { spawn } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { Socket } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

const scriptPath = join(dirname(fileURLToPath(import.meta.url)), "wait-for-http.sh");

interface TestServer {
  url: string;
  requestPaths: string[];
  requestHeaders: IncomingHttpHeaders[];
  close: () => Promise<void>;
}

async function startTestServer(): Promise<TestServer> {
  const requestPaths: string[] = [];
  const requestHeaders: IncomingHttpHeaders[] = [];
  const sockets = new Set<Socket>();

  const server: Server = createServer((req, res) => {
    const path = req.url ?? "/";
    requestPaths.push(path);
    requestHeaders.push({ ...req.headers });

    if (path === "/ok") {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("ok");
      return;
    }

    if (path === "/redirect") {
      res.writeHead(302, { location: "/ok" });
      res.end("redirect");
      return;
    }

    if (path === "/stall") {
      // Intentionally leave the connection open without responding.
      return;
    }

    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
  });

  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => {
      sockets.delete(socket);
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Expected an ephemeral TCP address for test HTTP server");
  }

  return {
    url: `http://127.0.0.1:${address.port}`,
    requestPaths,
    requestHeaders,
    close: async () => {
      for (const socket of sockets) {
        socket.destroy();
      }
      server.closeAllConnections?.();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      });
    },
  };
}

function buildEnv(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.CF_ACCESS_CLIENT_ID;
  delete env.CF_ACCESS_CLIENT_SECRET;
  delete env.WAIT_FOR_HTTP_CONNECT_TIMEOUT;
  delete env.WAIT_FOR_HTTP_MAX_TIME;

  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      delete env[key];
    } else {
      env[key] = value;
    }
  }
  return env;
}

interface RunResult {
  status: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  error?: Error;
}

function runWaitForHttp(
  args: string[],
  overrides: Record<string, string | undefined> = {},
  timeoutMs = 5_000,
): Promise<RunResult> {
  return new Promise((resolve) => {
    const child = spawn("bash", [scriptPath, ...args], {
      detached: true,
      env: buildEnv(overrides),
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let error: Error | undefined;

    const abortSignal = AbortSignal.timeout(timeoutMs);
    const onAbort = () => {
      timedOut = true;
      if (child.pid !== undefined) {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          child.kill("SIGKILL");
        }
      } else {
        child.kill("SIGKILL");
      }
    };
    abortSignal.addEventListener("abort", onAbort, { once: true });

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.once("error", (err) => {
      error = err;
    });
    child.once("close", (status, signal) => {
      abortSignal.removeEventListener("abort", onAbort);
      resolve({ status, signal, stdout, stderr, timedOut, error });
    });
  });
}

function createCurlStub(): { binDir: string; readArgs: () => string[]; cleanup: () => void } {
  const binDir = mkdtempSync(join(tmpdir(), "wait-for-http-curl-stub-"));
  const argsFile = join(binDir, "curl-args.nul");
  const stubPath = join(binDir, "curl");

  writeFileSync(
    stubPath,
    [
      "#!/usr/bin/env bash",
      "set -euo pipefail",
      'printf "%s\\0" "$@" > "$WAIT_FOR_HTTP_TEST_ARGS_FILE"',
      'printf "200"',
      "",
    ].join("\n"),
    "utf8",
  );
  chmodSync(stubPath, 0o755);

  return {
    binDir,
    readArgs: () => {
      const raw = readFileSync(argsFile, "utf8");
      return raw.split("\0").slice(0, -1);
    },
    cleanup: () => {
      rmSync(binDir, { recursive: true, force: true });
    },
  };
}

function findFlagValue(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1) {
    return undefined;
  }
  return args[index + 1];
}

describe("wait-for-http.sh", () => {
  let server: TestServer;
  const tempCleanups: Array<() => void> = [];

  beforeEach(async () => {
    server = await startTestServer();
  });

  afterEach(async () => {
    while (tempCleanups.length > 0) {
      tempCleanups.pop()?.();
    }
    await server.close();
  });

  it("exits 0 when the target returns HTTP 200", async () => {
    const result = await runWaitForHttp([`${server.url}/ok`, "1", "0"]);

    expect(result.error).toBe(undefined);
    expect(result.timedOut).toBe(false);
    expect(result.signal).toBeNull();
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("OK:");
    expect(result.stdout).toContain("status 200");
    expect(server.requestPaths).toEqual(["/ok"]);
  });

  it("rejects HTTP 302 redirects without following them", async () => {
    const result = await runWaitForHttp([`${server.url}/redirect`, "1", "0"]);

    expect(result.error).toBe(undefined);
    expect(result.timedOut).toBe(false);
    expect(result.signal).toBeNull();
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("last status 302");
    expect(server.requestPaths).toEqual(["/redirect"]);
  });

  it("aborts a stalled HTTP response quickly when WAIT_FOR_HTTP_MAX_TIME=1", async () => {
    const result = await runWaitForHttp(
      [`${server.url}/stall`, "1", "0"],
      { WAIT_FOR_HTTP_MAX_TIME: "1" },
      3_000,
    );

    expect(result.error).toBe(undefined);
    expect(result.timedOut).toBe(false);
    expect(result.signal).toBeNull();
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("last status 000");
    expect(server.requestPaths).toEqual(["/stall"]);
  });

  it("passes default --connect-timeout 5 and --max-time 10 to curl", async () => {
    const stub = createCurlStub();
    tempCleanups.push(stub.cleanup);

    const targetUrl = "https://example.invalid/health";
    const result = await runWaitForHttp([targetUrl, "1", "0"], {
      PATH: `${stub.binDir}:${process.env.PATH ?? ""}`,
      WAIT_FOR_HTTP_TEST_ARGS_FILE: join(stub.binDir, "curl-args.nul"),
    });

    expect(result.error).toBe(undefined);
    expect(result.timedOut).toBe(false);
    expect(result.status).toBe(0);
    const curlArgs = stub.readArgs();
    expect(findFlagValue(curlArgs, "--connect-timeout")).toBe("5");
    expect(findFlagValue(curlArgs, "--max-time")).toBe("10");
    expect(curlArgs.at(-1)).toBe(targetUrl);
  });

  it("forwards custom WAIT_FOR_HTTP_CONNECT_TIMEOUT and WAIT_FOR_HTTP_MAX_TIME to curl", async () => {
    const stub = createCurlStub();
    tempCleanups.push(stub.cleanup);

    const targetUrl = "https://example.invalid/health";
    const result = await runWaitForHttp([targetUrl, "1", "0"], {
      PATH: `${stub.binDir}:${process.env.PATH ?? ""}`,
      WAIT_FOR_HTTP_TEST_ARGS_FILE: join(stub.binDir, "curl-args.nul"),
      WAIT_FOR_HTTP_CONNECT_TIMEOUT: "3",
      WAIT_FOR_HTTP_MAX_TIME: "7",
    });

    expect(result.error).toBe(undefined);
    expect(result.timedOut).toBe(false);
    expect(result.status).toBe(0);
    const curlArgs = stub.readArgs();
    expect(findFlagValue(curlArgs, "--connect-timeout")).toBe("3");
    expect(findFlagValue(curlArgs, "--max-time")).toBe("7");
  });

  it("falls back to defaults 5 and 10 when timeout env overrides are empty strings", async () => {
    const stub = createCurlStub();
    tempCleanups.push(stub.cleanup);

    const targetUrl = "https://example.invalid/health";
    const result = await runWaitForHttp([targetUrl, "1", "0"], {
      PATH: `${stub.binDir}:${process.env.PATH ?? ""}`,
      WAIT_FOR_HTTP_TEST_ARGS_FILE: join(stub.binDir, "curl-args.nul"),
      WAIT_FOR_HTTP_CONNECT_TIMEOUT: "",
      WAIT_FOR_HTTP_MAX_TIME: "",
    });

    expect(result.error).toBe(undefined);
    expect(result.timedOut).toBe(false);
    expect(result.status).toBe(0);
    const curlArgs = stub.readArgs();
    expect(findFlagValue(curlArgs, "--connect-timeout")).toBe("5");
    expect(findFlagValue(curlArgs, "--max-time")).toBe("10");
  });

  it.each(["0", "-1", "abc", "1.5"])(
    "fails fast with exit 1 on invalid timeout override %j before issuing HTTP requests",
    async (invalidValue) => {
      for (const envName of ["WAIT_FOR_HTTP_CONNECT_TIMEOUT", "WAIT_FOR_HTTP_MAX_TIME"] as const) {
        const result = await runWaitForHttp([`${server.url}/ok`, "1", "0"], {
          [envName]: invalidValue,
        });

        expect(result.error).toBe(undefined);
        expect(result.timedOut).toBe(false);
        expect(result.signal).toBeNull();
        expect(result.status).toBe(1);
        expect(`${result.stdout}${result.stderr}`).toContain(envName);
      }

      expect(server.requestPaths).toEqual([]);
    },
  );

  it("forwards both Cloudflare Access headers when both env vars are set", async () => {
    const result = await runWaitForHttp([`${server.url}/ok`, "1", "0"], {
      CF_ACCESS_CLIENT_ID: "client-id-123",
      CF_ACCESS_CLIENT_SECRET: "client-secret-456",
    });

    expect(result.error).toBe(undefined);
    expect(result.timedOut).toBe(false);
    expect(result.status).toBe(0);
    expect(server.requestHeaders).toHaveLength(1);
    expect(server.requestHeaders[0]?.["cf-access-client-id"]).toBe("client-id-123");
    expect(server.requestHeaders[0]?.["cf-access-client-secret"]).toBe("client-secret-456");
  });

  it.each([{ CF_ACCESS_CLIENT_ID: "only-id" }, { CF_ACCESS_CLIENT_SECRET: "only-secret" }])(
    "exits 1 before issuing HTTP requests when only one Access env var is set (%j)",
    async (env) => {
      const result = await runWaitForHttp([`${server.url}/ok`, "1", "0"], env);

      expect(result.error).toBe(undefined);
      expect(result.timedOut).toBe(false);
      expect(result.status).toBe(1);
      expect(`${result.stdout}${result.stderr}`).toContain(
        "both CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET are required",
      );
      expect(server.requestPaths).toEqual([]);
    },
  );
});
