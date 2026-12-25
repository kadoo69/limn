import type { LiveEvent, MarksChange } from "@/lib/together/types";

const BASE_BACKOFF_MS = 500;
const MAX_BACKOFF_MS = 10_000;

/** 0.5 s, 1 s, 2 s up to 10 s with a small random spread so friends do not reconnect together. */
export function reconnectDelayMs(attempt: number): number {
  const base = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** attempt);
  return Math.min(MAX_BACKOFF_MS, Math.round(base * (0.85 + Math.random() * 0.3)));
}

function isMarksChange(value: unknown): value is MarksChange {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.put === "object" && record.put !== null) {
    const put = record.put as Record<string, unknown>;
    return (
      (typeof put.highlight === "object" && put.highlight !== null) ||
      (typeof put.note === "object" && put.note !== null)
    );
  }
  if (typeof record.drop === "object" && record.drop !== null) {
    const drop = record.drop as Record<string, unknown>;
    return typeof drop.highlight === "string" || typeof drop.note === "string";
  }
  return false;
}

function isLiveEvent(value: unknown): value is LiveEvent {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (record.type === "page") {
    return typeof record.view === "object" && record.view !== null;
  }
  if (record.type === "marks") {
    return (
      typeof record.key === "string" &&
      typeof record.rev === "number" &&
      Number.isInteger(record.rev) &&
      record.rev >= 0 &&
      isMarksChange(record.change)
    );
  }
  if (record.type === "place") {
    return typeof record.key === "string" && (record.place === null || typeof record.place === "object");
  }
  return false;
}

export interface SseParser {
  push(chunk: Uint8Array): LiveEvent[];
  end(): LiveEvent[];
}

/**
 * Hand-written incremental SSE parser. Survives chunks split anywhere,
 * including across multi-byte UTF-8 sequences and CRLF pairs.
 */
export function createSseParser(): SseParser {
  const decoder = new TextDecoder();
  let buffer = "";
  let dataLines: string[] = [];

  function dispatch(out: LiveEvent[]): void {
    if (dataLines.length === 0) return;
    const raw = dataLines.join("\n");
    dataLines = [];
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isLiveEvent(parsed)) out.push(parsed);
    } catch {
      // Ignore malformed frames rather than tearing down the stream.
    }
  }

  function feed(text: string, flush: boolean): LiveEvent[] {
    const out: LiveEvent[] = [];
    buffer += text;

    // Hold a trailing CR until the next chunk so a split CRLF does not become two breaks.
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
        // Ignore SSE comment keep-alives.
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
