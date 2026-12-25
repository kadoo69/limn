import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as answerPost } from "@/app/api/answer/route";
import { clearSpeechCache, MAX_CACHE_CHARS, speechCacheChars, synthesizeSpeech } from "@/lib/sarvam/bulbul";
import { SAYINGS } from "@/lib/sayings";
import { isAuthoredText, listBooks } from "@/lib/server/resolveBook";
import { resetRateLimits } from "@/lib/server/rateLimit";

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

/** Prism that finds nothing on the shelf, so every question is one call. */
const nothing = () => json({ model: "sarvam-prism", answers: { trick: { type: "noul", noul: 0 }, about: { type: "choice", choice: "none", probabilities: { none: 1 } } }, usage: { input_tokens: 1 } });

const say = (text: string) => answerPost(new Request("http://localhost/api/answer", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }),
}));

describe("what the server keeps", () => {
  let speechDir = "";

  beforeEach(async () => {
    process.env.SARVAM_API_KEY = "sk-test-value";
    speechDir = await mkdtemp(path.join(tmpdir(), "limn-speech-"));
    process.env.LIMN_SPEECH_DIR = speechDir;
    resetRateLimits();
    clearSpeechCache();
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    delete process.env.SARVAM_API_KEY;
    delete process.env.LIMN_SPEECH_DIR;
    await rm(speechDir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  });

  it("keeps the answer to a saying from Home, and never one to a reader's own words", async () => {
    const asked = vi.fn<typeof fetch>(async () => nothing());
    vi.stubGlobal("fetch", asked);
    for (const text of [SAYINGS[0], SAYINGS[0]]) expect((await say(text)).status).toBe(200);
    expect(asked).toHaveBeenCalledTimes(1);
    for (const text of ["My father never listened to me.", "My father never listened to me."]) expect((await say(text)).status).toBe(200);
    expect(asked).toHaveBeenCalledTimes(3);
  });

  it("knows the words that ship with the app from everything else", () => {
    const [book] = listBooks();
    expect(isAuthoredText(book.nodes[0].verbatimPassage)).toBe(true);
    expect(isAuthoredText("You said, “My father never listened to me”. Look at this line in your book. What would you change?")).toBe(false);
  });

  it("asks Bulbul once for equal lines, and its cache stays small", async () => {
    const clip = "A".repeat(MAX_CACHE_CHARS / 4);
    const asked = vi.fn<typeof fetch>(async () => json({ audios: [clip] }));
    vi.stubGlobal("fetch", asked);
    const line = (text: string) => synthesizeSpeech({ text, lang: "en-IN", cache: true });
    const [first, second] = await Promise.all([line("One."), line("One.")]);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(second.audioBase64).toBe(first.audioBase64);
    for (const text of ["Two.", "Three.", "Four.", "Five.", "Six."]) await line(text);
    expect(speechCacheChars()).toBeLessThanOrEqual(MAX_CACHE_CHARS);
    await line("Six.");
    expect(asked).toHaveBeenCalledTimes(6);
    // It moves about a hundred megabytes of made-up sound, which is slow on a busy computer.
  }, 30_000);
});
