import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as notePost } from "@/app/api/note/route";
import { POST as translatePost } from "@/app/api/translate/route";
import { resetRateLimits } from "@/lib/server/rateLimit";

const ORIGINAL_KEY = process.env.SARVAM_API_KEY;
const LINE = "Life is long enough, if you know how to use it.";

function send(body: unknown, opts: { ip?: string; signal?: AbortSignal } = {}) {
  return notePost(
    new Request("http://localhost/api/note", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": opts.ip ?? "10.0.0.4",
      },
      body: JSON.stringify(body),
      signal: opts.signal,
    }),
  );
}

function llmJson(content: string): Response {
  return new Response(
    JSON.stringify({
      id: "chat_1",
      object: "chat.completion",
      created: 1,
      model: "sarvam-105b",
      choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }],
      usage: { prompt_tokens: 42, completion_tokens: 18, total_tokens: 60 },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

function mayuraJson(translated_text: string): Response {
  return new Response(JSON.stringify({ request_id: "tr_1", translated_text }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

describe("POST /api/note", () => {
  beforeEach(() => {
    resetRateLimits();
    delete process.env.SARVAM_API_KEY;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (ORIGINAL_KEY === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = ORIGINAL_KEY;
  });

  it("validates input, returns 503 without a key, and keeps same-language same-script notes untouched", async () => {
    const mockFetch = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", mockFetch);

    expect((await send({ text: "   ", line: LINE, to: "en-IN" })).status).toBe(400);
    expect((await send({ text: "x".repeat(241), line: LINE, to: "en-IN" })).status).toBe(400);
    expect((await send({ text: "Nice", line: "x".repeat(601), to: "en-IN" })).status).toBe(400);
    expect((await send({ text: "Nice", line: LINE, to: "fr-FR" })).status).toBe(400);
    expect((await send({ text: "Yaar padh lo", line: LINE, to: "en-IN" })).status).toBe(503);

    // Unique script matching target returns as-is with zero upstream calls and no-store header.
    const tamil = "இதை மெதுவா படி, கடைசி வரி செம.";
    const sameScriptRes = await send({ text: tamil, line: LINE, to: "ta-IN" });
    expect(sameScriptRes.status).toBe(200);
    expect(sameScriptRes.headers.get("cache-control")).toContain("no-store");
    expect(await sameScriptRes.json()).toEqual({ text: tamil, from: "ta-IN", trace: [] });
    expect(mockFetch).not.toHaveBeenCalled();

    // Shared script (Devanagari) checks language with 105B and returns the original unchanged when it matches.
    process.env.SARVAM_API_KEY = "test-key";
    mockFetch.mockResolvedValueOnce(llmJson(JSON.stringify({ from: "hi-IN", text: "यह भाग धीरे पढ़ो।" })));
    const hindi = "यह वाला हिस्सा धीरे पढ़ना।";
    const sameHindiRes = await send({ text: hindi, line: LINE, to: "hi-IN" });
    expect(sameHindiRes.status).toBe(200);
    expect(await sameHindiRes.json()).toMatchObject({ text: hindi, from: "hi-IN" });
  });

  it("calls Sarvam 105B with strict JSON schema and keeps note and line out of instructions", async () => {
    process.env.SARVAM_API_KEY = "test-key";
    const noteText = "Isko padh ke mummy yaad aa gayi, ruk ke dobara padho.";
    const translated = "Reading this made me think of my mom. Stop and read it again.";
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      llmJson(JSON.stringify({ from: "hi-IN", text: translated })),
    );
    vi.stubGlobal("fetch", mockFetch);

    const res = await send({ text: noteText, line: LINE, to: "en-IN" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const data = await res.json();
    expect(data).toMatchObject({ text: translated, from: "hi-IN" });
    expect(data.trace).toHaveLength(1);
    expect(data.trace[0].product).toBe("Sarvam 105B");

    const [, init] = mockFetch.mock.calls[0];
    const sent = JSON.parse(String(init?.body)) as {
      model: string;
      response_format: { type: string; json_schema: { strict: boolean } };
      messages: { role: string; content: string }[];
    };
    expect(sent.model).toBe("sarvam-105b");
    expect(sent.response_format.type).toBe("json_schema");
    expect(sent.response_format.json_schema.strict).toBe(true);
    expect(sent.messages[0].content).not.toContain(noteText);
    expect(sent.messages[0].content).not.toContain(LINE);
    expect(JSON.parse(sent.messages[1].content)).toMatchObject({
      note: noteText,
      book_line: LINE,
      to_code: "en-IN",
    });
  });

  it("falls back to Mayura on bad 105B output or failure, and returns an error when both fail", async () => {
    process.env.SARVAM_API_KEY = "test-key";
    const cases = [
      { note: "Yaar ruk ke padho", to: "en-IN", bad: JSON.stringify({ from: "hi-IN", text: "   " }), mayura: "Wait and read it" },
      { note: "Nice line", to: "hi-IN", bad: JSON.stringify({ from: "en-IN", text: "अ".repeat(80) }), mayura: "बढ़िया लाइन" },
      { note: "இந்த வரியை ரெண்டு தடவை படி", to: "en-IN", bad: JSON.stringify({ from: "ta-IN", text: "indha variyai rendu thadavai padi" }), mayura: "Read this line twice" },
      { note: "ही ओळ खूप भारी आहे", to: "hi-IN", bad: JSON.stringify({ from: "hi-IN", text: "ही ओळ खूप भारी आहे" }), mayura: "यह पंक्ति कमाल की है" },
      { note: "Read this slowly", to: "ta-IN", bad: JSON.stringify({ from: "en-IN", text: "Read it gently" }), mayura: "இதை மெதுவாகப் படி" },
      { note: "यह हिस्सा धीरे पढ़ना", to: "mr-IN", bad: JSON.stringify({ from: "hi-IN", text: "यह हिस्सा धीरे पढ़ना" }), mayura: "हा भाग हळू वाच" },
    ] as const;

    for (const item of cases) {
      const mockFetch = vi.fn<typeof fetch>().mockImplementation(async (url) => {
        if (String(url).includes("/translate")) return mayuraJson(item.mayura);
        return llmJson(item.bad);
      });
      vi.stubGlobal("fetch", mockFetch);

      const res = await send({ text: item.note, line: LINE, to: item.to });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.text).toBe(item.mayura);
      expect(data.trace.map((t: { product: string }) => t.product)).toEqual(["Sarvam 105B", "Sarvam 105B", "Mayura"]);
    }

    // When both 105B and Mayura fail, the route returns the error shape.
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockImplementation(async () =>
        new Response(JSON.stringify({ error: { code: "err", message: "Upstream down" } }), {
          status: 500,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    const failed = await send({ text: "Yaar ruk ke padho", line: LINE, to: "en-IN" });
    expect(failed.status).toBe(502);
    expect(await failed.json()).toMatchObject({ error: { code: "UPSTREAM_ERROR" } });
  });

  it("stops upstream calls immediately when the request is aborted", async () => {
    process.env.SARVAM_API_KEY = "test-key";
    const controller = new AbortController();
    let forwarded: AbortSignal | null | undefined;
    const mockFetch = vi.fn<typeof fetch>((_url, init) => new Promise((_resolve, reject) => {
      forwarded = init?.signal;
      forwarded?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
      controller.abort();
    }));
    vi.stubGlobal("fetch", mockFetch);

    const res = await send({ text: "Yaar ruk ke padho", line: LINE, to: "en-IN" }, { signal: controller.signal });
    expect(res.status).toBe(499);
    expect(forwarded?.aborted).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("enforces its own rate limit of 80 requests in ten minutes", async () => {
    const tamil = "இதை மெதுவா படி.";
    for (let i = 0; i < 80; i += 1) {
      const res = await send({ text: tamil, line: LINE, to: "ta-IN" }, { ip: "10.0.0.77" });
      expect(res.status).toBe(200);
    }

    const blocked = await send({ text: tamil, line: LINE, to: "ta-IN" }, { ip: "10.0.0.77" });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();

    // /api/translate keeps its own bucket and is still allowed for the same IP.
    const other = await translatePost(
      new Request("http://localhost/api/translate", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.77" },
        body: JSON.stringify({ text: "Hello", from: "en-IN", to: "en-IN" }),
      }),
    );
    expect(other.status).toBe(200);
  });
});
