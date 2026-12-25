import "server-only";

import type { SarvamAI } from "sarvamai";
import type { StageVoice } from "@/lib/stageVoices";
import type { Lang, ProductTrace } from "@/lib/types";
import { callSarvam, DEFAULT_TIMEOUTS_MS, SARVAM_MODELS, SarvamRequestError } from "./client";

// Verified against bulbul:v4-flash persona catalog in tts.md and TextToSpeechSpeaker.d.mts.
// Bulbul v4 Flash has no dedicated ml-IN or od-IN personas; language_code selects the language.
export const BULBUL_SPEAKERS: Record<Lang, SarvamAI.TextToSpeechSpeaker> = {
  "en-IN": "chandrika_en_stories",
  "hi-IN": "roopa_hi_narration",
  "ta-IN": "gokul_ta_narration",
  "te-IN": "kavitha_te_narration",
  "kn-IN": "chaitra_kn_narration",
  "bn-IN": "roopa_bn_conversational",
  "mr-IN": "mrunal_mr_narration",
  "gu-IN": "pooja_gu_conversational",
  "pa-IN": "harpreet_pa_narration",
  "ml-IN": "shubh_en_narration_gentle",
  "od-IN": "shubh_en_narration_gentle",
};

/** Somebody reading at your side takes a little more time than an announcer. A scene keeps the pace of its actors. */
const READING_PACE = 0.92;
/** At Bulbul's own 22,050 there is nothing above about 10 kHz, and every voice sounds as if through a cloth. As MP3 the full sound is still smaller. */
const SAMPLE_RATE = 48_000;
/** Some fifty minutes of speech, however it is cut into clips. */
export const MAX_CACHE_CHARS = 64 * 1024 * 1024;
const MIME = "audio/mpeg";

interface CachedSpeech {
  audioBase64: string;
  mime: string;
}

/** Authored lines only, oldest use first. */
const speechCache = new Map<string, CachedSpeech>();
const onTheWay = new Map<string, Promise<SynthesizeResult>>();
let cachedChars = 0;

function keep(key: string, speech: CachedSpeech): void {
  speechCache.set(key, speech);
  cachedChars += speech.audioBase64.length;
  for (const [oldest, { audioBase64 }] of speechCache) {
    if (cachedChars <= MAX_CACHE_CHARS) break;
    speechCache.delete(oldest);
    cachedChars -= audioBase64.length;
  }
}

function cacheKey(speaker: string, lang: Lang, text: string): string {
  return `${speaker}\0${lang}\0${text}`;
}

export function clearSpeechCache(): void {
  speechCache.clear();
  onTheWay.clear();
  cachedChars = 0;
}

export const speechCacheChars = () => cachedChars;

export interface SynthesizeInput {
  text: string;
  lang: Lang;
  voice?: StageVoice;
  /** Only for text that ships with the app. What a reader said, or wrote, is never kept. */
  cache?: boolean;
  retryDelayMs?: number;
  signal?: AbortSignal;
}

export interface SynthesizeResult {
  audioBase64: string;
  mime: string;
  trace: ProductTrace[];
}

export async function synthesizeSpeech(input: SynthesizeInput): Promise<SynthesizeResult> {
  const speaker = input.voice ?? BULBUL_SPEAKERS[input.lang];
  if (!input.cache) return speak(input, speaker);

  const key = cacheKey(speaker, input.lang, input.text);
  const hit = speechCache.get(key);
  if (hit) {
    speechCache.delete(key);
    speechCache.set(key, hit);
    return { ...hit, trace: [] };
  }
  const same = onTheWay.get(key);
  if (same) return { ...(await same), trace: [] };

  // Others may be waiting for the same line, and it is kept, so one reader leaving does not stop it.
  const asked = speak({ ...input, signal: undefined }, speaker);
  onTheWay.set(key, asked);
  try {
    const { audioBase64, mime, trace } = await asked;
    keep(key, { audioBase64, mime });
    return { audioBase64, mime, trace };
  } finally {
    onTheWay.delete(key);
  }
}

async function speak(input: SynthesizeInput, speaker: SarvamAI.TextToSpeechSpeaker): Promise<SynthesizeResult> {
  const { data: response, trace } = await callSarvam(
    {
      product: "Bulbul",
      model: SARVAM_MODELS.tts,
      timeoutMs: DEFAULT_TIMEOUTS_MS.tts,
      retryDelayMs: input.retryDelayMs,
      signal: input.signal,
    },
    (client) =>
      client.textToSpeech.convert({
        text: input.text,
        language_code: input.lang,
        model: SARVAM_MODELS.tts,
        speaker,
        output_audio_codec: "mp3",
        speech_sample_rate: SAMPLE_RATE,
        pace: input.voice ? 1 : READING_PACE,
      }),
  );

  const audioBase64 = response.audios?.[0];
  if (!audioBase64) {
    throw new SarvamRequestError({
      message: "Bulbul returned no audio.",
      code: "INVALID_MODEL_OUTPUT",
      status: 502,
    });
  }

  return { audioBase64, mime: MIME, trace: [trace] };
}
