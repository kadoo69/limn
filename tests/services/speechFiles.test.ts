import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearSpeechCache, synthesizeSpeech } from "@/lib/sarvam/bulbul";

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

const CLIP = Buffer.from("sample-mp3-audio").toString("base64");

async function waitForMp3(dir: string): Promise<string[]> {
  const until = Date.now() + 2_000;
  while (Date.now() < until) {
    const names = await readdir(dir).catch(() => [] as string[]);
    if (names.some((name) => name.endsWith(".mp3"))) return names;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return [];
}

describe("speech kept on disk", () => {
  let dir = "";

  beforeEach(async () => {
    process.env.SARVAM_API_KEY = "sk-test-value";
    dir = await mkdtemp(path.join(tmpdir(), "limn-speech-"));
    process.env.LIMN_SPEECH_DIR = dir;
    clearSpeechCache();
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    delete process.env.SARVAM_API_KEY;
    delete process.env.LIMN_SPEECH_DIR;
    await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  });

  it("keeps a cached line across clearSpeechCache without a second fetch", async () => {
    const asked = vi.fn<typeof fetch>(async () => json({ audios: [CLIP] }));
    vi.stubGlobal("fetch", asked);

    const first = await synthesizeSpeech({ text: "Open the book.", lang: "en-IN", cache: true });
    expect(first.trace).toHaveLength(1);
    const names = await waitForMp3(dir);
    expect(names.some((name) => /^[0-9a-f]{64}\.mp3$/.test(name))).toBe(true);

    clearSpeechCache();
    const second = await synthesizeSpeech({ text: "Open the book.", lang: "en-IN", cache: true });
    expect(asked).toHaveBeenCalledTimes(1);
    expect(second.audioBase64).toBe(first.audioBase64);
    expect(second.trace).toEqual([]);
  });

  it("leaves the folder empty when cache is false", async () => {
    const asked = vi.fn<typeof fetch>(async () => json({ audios: [CLIP] }));
    vi.stubGlobal("fetch", asked);

    await synthesizeSpeech({ text: "Reader spoke this.", lang: "en-IN", cache: false });
    expect(await readdir(dir)).toEqual([]);
    await synthesizeSpeech({ text: "Reader spoke this.", lang: "en-IN", cache: false });
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it("still returns speech when the folder cannot be used", async () => {
    const blocker = path.join(dir, "not-a-dir");
    await writeFile(blocker, "x");
    process.env.LIMN_SPEECH_DIR = blocker;
    const asked = vi.fn<typeof fetch>(async () => json({ audios: [CLIP] }));
    vi.stubGlobal("fetch", asked);

    const result = await synthesizeSpeech({ text: "Still spoken.", lang: "en-IN", cache: true });
    expect(result.audioBase64).toBe(CLIP);
    expect(result.mime).toBe("audio/mpeg");
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it("uses the system temporary folder on Vercel and reuses cached audio", async () => {
    delete process.env.LIMN_SPEECH_DIR;
    vi.stubEnv("VERCEL", "1");
    const vercelDir = path.join(tmpdir(), "limn-speech");
    const before = new Set(await readdir(vercelDir).catch(() => [] as string[]));
    const asked = vi.fn<typeof fetch>(async () => json({ audios: [CLIP] }));
    vi.stubGlobal("fetch", asked);

    const uniqueLine = `Vercel temporary speech check ${Date.now()}.`;
    try {
      const first = await synthesizeSpeech({ text: uniqueLine, lang: "en-IN", cache: true });
      expect(first.trace).toHaveLength(1);
      await vi.waitFor(async () => {
        const names = await readdir(vercelDir).catch(() => [] as string[]);
        expect(names.some((name) => name.endsWith(".mp3") && !before.has(name))).toBe(true);
      });

      clearSpeechCache();
      const second = await synthesizeSpeech({ text: uniqueLine, lang: "en-IN", cache: true });
      expect(asked).toHaveBeenCalledTimes(1);
      expect(second.audioBase64).toBe(first.audioBase64);
      expect(second.trace).toEqual([]);
    } finally {
      const after = await readdir(vercelDir).catch(() => [] as string[]);
      for (const name of after) {
        if (!before.has(name)) await rm(path.join(vercelDir, name), { force: true }).catch(() => {});
      }
    }
  });
});
