import "server-only";

export interface RedisConfig {
  url: string;
  token: string;
}

export type RedisCommand = (string | number)[];

export interface RedisCallOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
}

export class RedisError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RedisError";
  }
}

const DEFAULT_TIMEOUT_MS = 5_000;

/** Present only when a matching pair of Upstash or Vercel KV REST credentials is set. */
export function redisConfig(): RedisConfig | null {
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (upstashUrl && upstashToken) {
    return { url: upstashUrl.replace(/\/+$/, ""), token: upstashToken };
  }
  const kvUrl = process.env.KV_REST_API_URL?.trim();
  const kvToken = process.env.KV_REST_API_TOKEN?.trim();
  if (kvUrl && kvToken) {
    return { url: kvUrl.replace(/\/+$/, ""), token: kvToken };
  }
  return null;
}

/** Races work against a timer and aborts its signal so slow Redis calls cannot hang a route. */
export function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      controller.abort();
      reject(new RedisError("Redis request timed out."));
    }, ms);
    run(controller.signal).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function authHeaders(config: RedisConfig, extra?: Record<string, string>): Record<string, string> {
  // The token lives only in this header and never enters URLs, logs, or error messages.
  return {
    Authorization: `Bearer ${config.token}`,
    ...(extra ?? {}),
  };
}

function combineSignals(outer: AbortSignal | undefined, inner: AbortSignal): AbortSignal {
  return outer ? AbortSignal.any([outer, inner]) : inner;
}

/** Runs one Redis command over the Upstash REST API. */
export async function redisCommand(
  config: RedisConfig,
  command: RedisCommand,
  opts: RedisCallOptions = {},
): Promise<unknown> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  return withTimeout(timeoutMs, async (timeoutSignal) => {
    let res: Response;
    try {
      res = await fetch(config.url, {
        method: "POST",
        headers: authHeaders(config, { "Content-Type": "application/json" }),
        body: JSON.stringify(command),
        signal: combineSignals(opts.signal, timeoutSignal),
      });
    } catch {
      throw new RedisError("Could not reach Redis.");
    }
    if (!res.ok) {
      throw new RedisError(`Redis rejected the request (${res.status}).`);
    }
    let body: unknown;
    try {
      body = (await res.json()) as unknown;
    } catch {
      throw new RedisError("Redis returned unreadable JSON.");
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new RedisError("Redis returned an unexpected response.");
    }
    const record = body as { result?: unknown; error?: unknown };
    if (typeof record.error === "string") {
      throw new RedisError("Redis command failed.");
    }
    return record.result;
  });
}

/** Sends a batch of commands to /pipeline in one HTTP round-trip. */
export async function redisPipeline(
  config: RedisConfig,
  commands: RedisCommand[],
  opts: RedisCallOptions = {},
): Promise<unknown[]> {
  if (commands.length === 0) return [];
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  return withTimeout(timeoutMs, async (timeoutSignal) => {
    let res: Response;
    try {
      res = await fetch(`${config.url}/pipeline`, {
        method: "POST",
        headers: authHeaders(config, { "Content-Type": "application/json" }),
        body: JSON.stringify(commands),
        signal: combineSignals(opts.signal, timeoutSignal),
      });
    } catch {
      throw new RedisError("Could not reach Redis.");
    }
    if (!res.ok) {
      throw new RedisError(`Redis pipeline failed (${res.status}).`);
    }
    let body: unknown;
    try {
      body = (await res.json()) as unknown;
    } catch {
      throw new RedisError("Redis returned unreadable pipeline JSON.");
    }
    if (!Array.isArray(body) || body.length !== commands.length) {
      throw new RedisError("Redis pipeline response length mismatch.");
    }
    const results: unknown[] = [];
    for (const entry of body) {
      if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
        throw new RedisError("Redis pipeline entry was malformed.");
      }
      const record = entry as { result?: unknown; error?: unknown };
      if (typeof record.error === "string") {
        throw new RedisError("Redis pipeline command failed.");
      }
      results.push(record.result);
    }
    return results;
  });
}

/** Opens an Upstash REST SSE subscription stream for one channel. */
export async function redisSubscribe(
  config: RedisConfig,
  channel: string,
  signal: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  let res: Response;
  try {
    res = await fetch(`${config.url}/subscribe/${encodeURIComponent(channel)}`, {
      method: "POST",
      headers: authHeaders(config, { Accept: "text/event-stream" }),
      signal,
    });
  } catch {
    throw new RedisError("Could not subscribe to Redis channel.");
  }
  if (!res.ok || !res.body) {
    throw new RedisError(`Redis subscribe failed (${res.status}).`);
  }
  return res.body;
}

/** Extracts message payloads from Upstash SSE frames (`data: message,<channel>,<payload>`). */
export function createPubSubParser(): {
  push(chunk: Uint8Array): string[];
  end(): string[];
} {
  const decoder = new TextDecoder();
  let buffer = "";
  let dataLines: string[] = [];

  function dispatch(out: string[]): void {
    if (dataLines.length === 0) return;
    const raw = dataLines.join("\n");
    dataLines = [];
    if (!raw.startsWith("message,")) return;
    const afterKind = raw.slice("message,".length);
    const sep = afterKind.indexOf(",");
    if (sep < 0) return;
    out.push(afterKind.slice(sep + 1));
  }

  function feed(text: string, flush: boolean): string[] {
    const out: string[] = [];
    buffer += text;

    let trailingCr = false;
    if (!flush && buffer.endsWith("\r")) {
      trailingCr = true;
      buffer = buffer.slice(0, -1);
    }

    const normalized = buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const lines = normalized.split("\n");
    buffer = flush ? "" : (lines.pop() ?? "");
    if (trailingCr) buffer += "\r";

    for (const line of lines) {
      if (line === "") {
        dispatch(out);
      } else if (line.startsWith(":")) {
        // Ignore SSE keep-alive comments.
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(line.startsWith("data: ") ? 6 : 5));
      }
    }
    return out;
  }

  return {
    push: (chunk) => feed(decoder.decode(chunk, { stream: true }), false),
    end: () => feed(decoder.decode(), true),
  };
}
