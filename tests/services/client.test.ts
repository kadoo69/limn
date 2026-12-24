import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  callSarvam,
  hasApiKey,
  mapSarvamError,
  NoKeyError,
  prismTokens,
  OutOfCreditError,
  requireApiKey,
  SarvamRequestError,
  SarvamTimeoutError,
} from "@/lib/sarvam/client";
import { SarvamAIError, SarvamAITimeoutError } from "sarvamai";

const ORIGINAL_KEY = process.env.SARVAM_API_KEY;

function jsonResponse(status: number, body: unknown, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...(headers ?? {}) },
  });
}

describe("sarvam client", () => {
  beforeEach(() => {
    delete process.env.SARVAM_API_KEY;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (ORIGINAL_KEY === undefined) {
      delete process.env.SARVAM_API_KEY;
    } else {
      process.env.SARVAM_API_KEY = ORIGINAL_KEY;
    }
  });

  it("reads SARVAM_API_KEY lazily and throws NoKeyError when missing or blank", () => {
    expect(hasApiKey()).toBe(false);
    expect(() => requireApiKey()).toThrow(NoKeyError);

    process.env.SARVAM_API_KEY = "   ";
    expect(hasApiKey()).toBe(false);
    expect(() => requireApiKey()).toThrow(NoKeyError);

    process.env.SARVAM_API_KEY = "sk-test-value";
    expect(hasApiKey()).toBe(true);
    expect(requireApiKey()).toBe("sk-test-value");
  });

  it("measures round trip ms and records inputTokens", async () => {
    process.env.SARVAM_API_KEY = "sk-test-value";
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(200, {
        model: "sarvam-prism",
        answers: { q: { type: "noul", noul: 0.2 } },
        usage: { input_tokens: 77, output_tokens: 0 },
      }),
    );
    vi.stubGlobal("fetch", mockFetch);

    const result = await callSarvam(
      {
        product: "Sarvam Prism",
        model: "sarvam-prism",
        retryDelayMs: 0,
        inputTokens: prismTokens,
      },
      (client) =>
        client.decisions.create({
          model: "sarvam-prism",
          state: { text: "hello" },
          questions: { q: { type: "noul", instructions: "Is this a greeting?" } },
        }),
    );

    expect(result.trace.product).toBe("Sarvam Prism");
    expect(result.trace.model).toBe("sarvam-prism");
    expect(result.trace.inputTokens).toBe(77);
    expect(Number.isInteger(result.trace.ms)).toBe(true);
    expect(result.trace.ms).toBeGreaterThanOrEqual(0);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("retries once on 429 rate limit and succeeds", async () => {
    process.env.SARVAM_API_KEY = "sk-test-value";
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse(429, { error: { code: "rate_limit_exceeded_error", message: "Slow down" } }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          model: "sarvam-prism",
          answers: { q: { type: "noul", noul: 0.4 } },
          usage: { input_tokens: 10, output_tokens: 0 },
        }),
      );
    vi.stubGlobal("fetch", mockFetch);

    const res = await callSarvam(
      { product: "Sarvam Prism", model: "sarvam-prism", retryDelayMs: 0 },
      (client) =>
        client.decisions.create({
          model: "sarvam-prism",
          state: "ok",
          questions: { q: { type: "noul", instructions: "check" } },
        }),
    );

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(res.data.answers.q).toEqual({ type: "noul", noul: 0.4 });
  });

  it("does not retry 429 seat_budget_exhausted_error", async () => {
    process.env.SARVAM_API_KEY = "sk-test-value";
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(429, { error: { code: "seat_budget_exhausted_error", message: "Budget spent" } }),
    );
    vi.stubGlobal("fetch", mockFetch);

    await expect(
      callSarvam(
        { product: "Sarvam Prism", model: "sarvam-prism", retryDelayMs: 0 },
        (client) =>
          client.decisions.create({
            model: "sarvam-prism",
            state: "ok",
            questions: { q: { type: "noul", instructions: "check" } },
          }),
      ),
    ).rejects.toMatchObject({ code: "SEAT_BUDGET_EXHAUSTED", status: 429 });

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("retries once on 503 and succeeds", async () => {
    process.env.SARVAM_API_KEY = "sk-test-value";
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse(503, { error: { code: "model_overloaded", message: "Busy" } }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          model: "sarvam-prism",
          answers: { q: { type: "noul", noul: 0.8 } },
          usage: { input_tokens: 12, output_tokens: 0 },
        }),
      );
    vi.stubGlobal("fetch", mockFetch);

    await callSarvam(
      { product: "Sarvam Prism", model: "sarvam-prism", retryDelayMs: 0 },
      (client) =>
        client.decisions.create({
          model: "sarvam-prism",
          state: "ok",
          questions: { q: { type: "noul", instructions: "check" } },
        }),
    );

    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("maps 402 to OutOfCreditError without retrying", async () => {
    process.env.SARVAM_API_KEY = "sk-test-value";
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(402, { error: { code: "insufficient_quota_error", message: "No credits available." } }),
    );
    vi.stubGlobal("fetch", mockFetch);

    await expect(
      callSarvam(
        { product: "Sarvam Prism", model: "sarvam-prism", retryDelayMs: 0 },
        (client) =>
          client.decisions.create({
            model: "sarvam-prism",
            state: "ok",
            questions: { q: { type: "noul", instructions: "check" } },
          }),
      ),
    ).rejects.toBeInstanceOf(OutOfCreditError);

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it.each([400, 401, 403, 404, 422, 500, 502])("does not retry HTTP %i", async (status) => {
    process.env.SARVAM_API_KEY = "sk-test-value";
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(status, { error: { code: "err", message: `fail ${status}` } }),
    );
    vi.stubGlobal("fetch", mockFetch);

    await expect(
      callSarvam(
        { product: "Sarvam Prism", model: "sarvam-prism", retryDelayMs: 0 },
        (client) =>
          client.decisions.create({
            model: "sarvam-prism",
            state: "ok",
            questions: { q: { type: "noul", instructions: "check" } },
          }),
      ),
    ).rejects.toBeInstanceOf(SarvamRequestError);

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("does not ask again before the time Sarvam gave", async () => {
    process.env.SARVAM_API_KEY = "sk-test-value";
    const mockFetch = vi.fn<typeof fetch>(async () => jsonResponse(429, { error: { message: "Slow down" } }, { "Retry-After": "30" }));
    const ask = callSarvam({ product: "Mayura", model: "mayura:v1", fetch: mockFetch }, (client) =>
      client.text.translate({ input: "Hello", source_language_code: "en-IN", target_language_code: "hi-IN" }));
    await expect(ask).rejects.toMatchObject({ code: "RATE_LIMITED" });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("stops the call to Sarvam when the reader no longer wants it", async () => {
    process.env.SARVAM_API_KEY = "sk-test-value";
    const reader = new AbortController();
    let sent: AbortSignal | null | undefined;
    const mockFetch = vi.fn<typeof fetch>((_url, init) => new Promise((_resolve, reject) => {
      sent = init?.signal;
      sent?.addEventListener("abort", () => reject(new DOMException("Stopped", "AbortError")));
      reader.abort();
    }));
    const ask = () => callSarvam({ product: "Mayura", model: "mayura:v1", fetch: mockFetch, signal: reader.signal }, (client) =>
      client.text.translate({ input: "Hello", source_language_code: "en-IN", target_language_code: "hi-IN" }));
    await expect(ask()).rejects.toMatchObject({ code: "CANCELLED" });
    expect(sent?.aborted).toBe(true);
    await expect(ask()).rejects.toMatchObject({ code: "CANCELLED" });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("maps timeouts and Document AI Problem Details errors and redacts keys", () => {
    process.env.SARVAM_API_KEY = "secret-key-xyz";

    const timeout = mapSarvamError(new SarvamAITimeoutError("timed out"));
    expect(timeout).toBeInstanceOf(SarvamTimeoutError);
    expect((timeout as SarvamTimeoutError).status).toBe(504);

    const docAiErr = mapSarvamError(
      new SarvamAIError({
        statusCode: 400,
        body: {
          code: "MODEL_INVALID",
          detail: "Bad model for key secret-key-xyz",
          request_id: "req_123",
        },
      }),
    );
    expect(docAiErr).toBeInstanceOf(SarvamRequestError);
    expect(docAiErr.message).not.toContain("secret-key-xyz");
    expect(docAiErr.message).toContain("[redacted]");
    expect((docAiErr as SarvamRequestError).requestId).toBe("req_123");

    const auth401 = mapSarvamError(new SarvamAIError({ statusCode: 401, body: { detail: "Unauthorized" } }));
    expect((auth401 as SarvamRequestError).code).toBe("AUTH_ERROR");
  });
});
