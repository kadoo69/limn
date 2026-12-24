import "server-only";

import { SarvamAIClient, SarvamAIError, SarvamAITimeoutError } from "sarvamai";
import type { ProductTrace } from "@/lib/types";

export const SARVAM_MODELS = {
  prism: "sarvam-prism",
  llm: "sarvam-105b",
  llmConversations: "sarvam-105b-conversations",
  stt: "saaras:v4",
  tts: "bulbul:v4-flash",
  translate: "mayura:v1",
  docAi: "sarvam-vision-v1",
} as const;

export const DEFAULT_TIMEOUTS_MS = {
  prism: 12_000,
  follow: 5_000,
  llm: 45_000,
  llmOutline: 40_000,
  llmQuestions: 30_000,
  planner: 6_000,
  stt: 25_000,
  tts: 20_000,
  translate: 12_000,
  docAi: 20_000,
} as const;

const DEFAULT_RETRY_DELAY_MS = 250;
const MAX_RETRY_AFTER_MS = 5_000;

export class NoKeyError extends Error {
  readonly code = "NO_KEY";
  readonly status = 503;

  constructor(message = "Live Sarvam AI calls are turned off because SARVAM_API_KEY is not set.") {
    super(message);
    this.name = "NoKeyError";
  }
}

export class SarvamRequestError extends Error {
  readonly code: string;
  readonly status: number;
  readonly upstreamStatus?: number;
  readonly requestId?: string;
  readonly upstreamCode?: string;
  readonly retryable: boolean;

  constructor(opts: {
    message: string;
    code: string;
    status: number;
    upstreamStatus?: number;
    requestId?: string;
    upstreamCode?: string;
    retryable?: boolean;
    cause?: unknown;
  }) {
    super(opts.message, opts.cause !== undefined ? { cause: opts.cause } : undefined);
    this.name = "SarvamRequestError";
    this.code = opts.code;
    this.status = opts.status;
    this.upstreamStatus = opts.upstreamStatus;
    this.requestId = opts.requestId;
    this.upstreamCode = opts.upstreamCode;
    this.retryable = opts.retryable ?? false;
  }
}

export class OutOfCreditError extends SarvamRequestError {
  constructor(opts?: { requestId?: string; cause?: unknown }) {
    super({
      message: "Your Sarvam AI credit balance is empty. Add credits in Billing to continue live calls.",
      code: "OUT_OF_CREDIT",
      status: 402,
      upstreamStatus: 402,
      requestId: opts?.requestId,
      upstreamCode: "insufficient_quota_error",
      retryable: false,
      cause: opts?.cause,
    });
    this.name = "OutOfCreditError";
  }
}

export class SarvamTimeoutError extends SarvamRequestError {
  constructor(message = "Sarvam AI did not respond before the timeout.", cause?: unknown) {
    super({
      message,
      code: "TIMEOUT",
      status: 504,
      retryable: false,
      cause,
    });
    this.name = "SarvamTimeoutError";
  }
}

export function hasApiKey(): boolean {
  const key = process.env.SARVAM_API_KEY?.trim();
  return Boolean(key);
}

export function requireApiKey(): string {
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key) {
    throw new NoKeyError();
  }
  // A header can only carry printable ASCII. Text pasted into a prompt can bring hidden characters with it.
  if (!/^[\x21-\x7e]+$/.test(key)) {
    throw new SarvamRequestError({
      message: "SARVAM_API_KEY contains hidden or invalid characters. Save the key again.",
      code: "BAD_KEY",
      status: 503,
    });
  }
  return key;
}

export interface CreateClientOptions {
  apiKey?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
  signal?: AbortSignal;
}

/** The SDK stops a call that takes too long. This also stops one that nobody is waiting for any more. */
function stoppable(send: typeof fetch, signal: AbortSignal): typeof fetch {
  return (input, init) => send(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal });
}

export function getSarvamClient(options: CreateClientOptions = {}): SarvamAIClient {
  const apiSubscriptionKey = options.apiKey?.trim() || requireApiKey();
  const timeoutSeconds = (options.timeoutMs ?? DEFAULT_TIMEOUTS_MS.prism) / 1000;
  const send = options.signal ? stoppable(options.fetch ?? fetch, options.signal) : options.fetch;
  // Disable SDK automatic retries so we control the exact single-retry rule for 429 and 503.
  return new SarvamAIClient({
    apiSubscriptionKey,
    maxRetries: 0,
    timeoutInSeconds: timeoutSeconds,
    ...(send ? { fetch: send } : {}),
  });
}

interface ParsedBodyError {
  code?: string;
  message?: string;
  requestId?: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function parseErrorBody(body: unknown): ParsedBodyError {
  const root = asRecord(body);
  if (!root) {
    return { message: asString(body) };
  }
  const nestedError = asRecord(root.error);
  if (nestedError) {
    return {
      code: asString(nestedError.code) ?? asString(root.code),
      message: asString(nestedError.message) ?? asString(root.message) ?? asString(root.detail),
      requestId: asString(nestedError.request_id) ?? asString(root.request_id),
    };
  }
  // Document AI Problem Details puts code/message/detail at the top level.
  return {
    code: asString(root.code),
    message: asString(root.message) ?? asString(root.detail) ?? asString(root.title),
    requestId: asString(root.request_id),
  };
}

function sanitizeMessage(message: string | undefined, fallback: string): string {
  if (!message) return fallback;
  const key = process.env.SARVAM_API_KEY?.trim();
  const cleaned = key ? message.split(key).join("[redacted]") : message;
  return cleaned.length > 240 ? `${cleaned.slice(0, 237)}...` : cleaned;
}

/** The system error code (ENOTFOUND, ECONNREFUSED and so on) behind a failed fetch. */
function networkCode(err: unknown): string | undefined {
  let current: unknown = err;
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    const code = asString((current as Error & { code?: unknown }).code);
    if (code) return code;
    current = current.cause;
  }
  return undefined;
}

export function mapSarvamError(err: unknown): Error {
  if (err instanceof NoKeyError || err instanceof SarvamRequestError) {
    return err;
  }
  if (err instanceof SarvamAITimeoutError) {
    return new SarvamTimeoutError("Sarvam AI did not respond before the timeout.", err);
  }
  if (err instanceof SarvamAIError) {
    const status = err.statusCode;
    const parsed = parseErrorBody(err.body);
    const requestId = parsed.requestId ?? err.requestId;

    if (status === undefined) {
      const reason = networkCode(err);
      return new SarvamRequestError({
        message: `Could not reach Sarvam AI${reason ? ` (${reason})` : ""}. Check the internet connection.`,
        code: "NETWORK_ERROR",
        status: 502,
        cause: err,
      });
    }

    if (status === 402) {
      return new OutOfCreditError({ requestId, cause: err });
    }
    if (status === 401 || status === 403) {
      return new SarvamRequestError({
        message: "Sarvam AI rejected the API key. Check SARVAM_API_KEY on the server.",
        code: "AUTH_ERROR",
        status: 502,
        upstreamStatus: status,
        requestId,
        upstreamCode: parsed.code,
        retryable: false,
        cause: err,
      });
    }
    if (status === 429) {
      if (parsed.code === "seat_budget_exhausted_error") {
        return new SarvamRequestError({
          message: "Your Sarvam AI seat spend budget is exhausted for this period.",
          code: "SEAT_BUDGET_EXHAUSTED",
          status: 429,
          upstreamStatus: 429,
          requestId,
          upstreamCode: parsed.code,
          retryable: false,
          cause: err,
        });
      }
      return new SarvamRequestError({
        message: sanitizeMessage(parsed.message, "Sarvam AI rate limit reached. Try again shortly."),
        code: "RATE_LIMITED",
        status: 429,
        upstreamStatus: 429,
        requestId,
        upstreamCode: parsed.code,
        retryable: true,
        cause: err,
      });
    }
    if (status === 503) {
      return new SarvamRequestError({
        message: sanitizeMessage(parsed.message, "Sarvam AI is temporarily unavailable. Try again shortly."),
        code: "UPSTREAM_UNAVAILABLE",
        status: 503,
        upstreamStatus: 503,
        requestId,
        upstreamCode: parsed.code,
        retryable: true,
        cause: err,
      });
    }
    if (status === 400 || status === 413 || status === 422) {
      return new SarvamRequestError({
        message: sanitizeMessage(parsed.message, "Sarvam AI rejected the request."),
        code: "UPSTREAM_INVALID",
        status,
        upstreamStatus: status,
        requestId,
        upstreamCode: parsed.code,
        retryable: false,
        cause: err,
      });
    }
    if (status === 404) {
      return new SarvamRequestError({
        message: sanitizeMessage(parsed.message, "The requested Sarvam AI resource was not found."),
        code: "UPSTREAM_NOT_FOUND",
        status: 404,
        upstreamStatus: 404,
        requestId,
        upstreamCode: parsed.code,
        retryable: false,
        cause: err,
      });
    }
    return new SarvamRequestError({
      message: sanitizeMessage(parsed.message, "Sarvam AI could not complete the request."),
      code: "UPSTREAM_ERROR",
      status: 502,
      upstreamStatus: status,
      requestId,
      upstreamCode: parsed.code,
      retryable: false,
      cause: err,
    });
  }
  if (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")) {
    return new SarvamTimeoutError("Sarvam AI did not respond before the timeout.", err);
  }
  return new SarvamRequestError({
    message: "Sarvam AI could not complete the request.",
    code: "UPSTREAM_ERROR",
    status: 502,
    retryable: false,
    cause: err,
  });
}

/** How long Sarvam asks us to wait. Null when that is longer than a reader should, so nothing is asked again too early. */
function getRetryDelayMs(err: unknown, fallbackMs: number): number | null {
  if (err instanceof SarvamAIError && err.rawResponse?.headers) {
    const header = err.rawResponse.headers.get("retry-after");
    if (header) {
      const seconds = Number(header);
      const ms = Number.isFinite(seconds) ? Math.round(seconds * 1000) : Date.parse(header) - Date.now();
      if (ms > 0) return ms > MAX_RETRY_AFTER_MS ? null : ms;
    }
  }
  return fallbackMs;
}

function stopIfUnwanted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new SarvamRequestError({ message: "The reader stopped waiting.", code: "CANCELLED", status: 499 });
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shouldRetryOnce(mapped: Error): boolean {
  if (!(mapped instanceof SarvamRequestError)) return false;
  if (mapped.upstreamStatus === 503) return true;
  if (mapped.upstreamStatus === 429 && mapped.upstreamCode !== "seat_budget_exhausted_error") {
    return true;
  }
  return false;
}

function usageNumber(data: unknown, key: string): number | undefined {
  const value = asRecord(asRecord(data)?.usage)?.[key];
  return typeof value === "number" ? value : undefined;
}

/** Token readers take unknown so that the response type is inferred from the call itself. */
export const promptTokens = (data: unknown) => usageNumber(data, "prompt_tokens");
export const prismTokens = (data: unknown) => usageNumber(data, "input_tokens");

export interface CallSarvamOptions {
  product: ProductTrace["product"];
  model: string;
  timeoutMs?: number;
  retryDelayMs?: number;
  fetch?: typeof fetch;
  /** Ends the call when the reader has gone or has asked for something else. */
  signal?: AbortSignal;
  inputTokens?: (data: unknown) => number | undefined;
}

export async function callSarvam<T>(
  opts: CallSarvamOptions,
  fn: (client: SarvamAIClient) => Promise<T>,
): Promise<{ data: T; trace: ProductTrace }> {
  stopIfUnwanted(opts.signal);
  const client = getSarvamClient({ timeoutMs: opts.timeoutMs, fetch: opts.fetch, signal: opts.signal });
  const retryDelay = opts.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
  const start = performance.now();

  let data: T;
  try {
    data = await fn(client);
  } catch (firstErr) {
    stopIfUnwanted(opts.signal);
    const mapped = mapSarvamError(firstErr);
    const delay = getRetryDelayMs(firstErr, retryDelay);
    if (!shouldRetryOnce(mapped) || delay === null) {
      throw mapped;
    }
    await sleep(delay);
    stopIfUnwanted(opts.signal);
    try {
      data = await fn(client);
    } catch (secondErr) {
      throw mapSarvamError(secondErr);
    }
  }

  const ms = Math.max(0, Math.round(performance.now() - start));
  const inputTokens = opts.inputTokens ? opts.inputTokens(data) : undefined;
  const trace: ProductTrace = {
    product: opts.product,
    model: opts.model,
    ms,
    ...(typeof inputTokens === "number" ? { inputTokens } : {}),
  };
  return { data, trace };
}
