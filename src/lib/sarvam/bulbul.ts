import "server-only";

import type { SarvamAI } from "sarvamai";
import type { StageVoice } from "@/lib/stageVoices";
import type { Lang, ProductTrace } from "@/lib/types";
import { callSarvam, DEFAULT_TIMEOUTS_MS, SARVAM_MODELS, SarvamRequestError } from "./client";

// Verified against bulbul:v4-flash persona catalog in tts.md and TextToSpeechSpeaker.d.mts.
// Bulbul v4 Flash has no dedicated ml-IN or od-IN personas; language_code selects the language.
export const BULBUL_SPEAKERS: Record<Lang, SarvamAI.TextToSpeechSpeaker> = {
  "en-IN": "shubh_en_narration",
  "hi-IN": "ishita_hi_edtech",
  "ta-IN": "gokul_ta_narration",
  "te-IN": "kavitha_te_narration",
  "kn-IN": "chaitra_kn_narration",
  "bn-IN": "roopa_bn_conversational",
  "mr-IN": "mrunal_mr_narration",
  "gu-IN": "pooja_gu_conversational",
  "pa-IN": "harpreet_pa_narration",
  "ml-IN": "shubh_en_narration",
  "od-IN": "shubh_en_narration",
};

const MAX_CACHE_ENTRIES = 200;
const WAV_MIME = "audio/wav";

interface CachedSpeech {
  audioBase64: string;
  mime: string;
}

const speechCache = new Map<string, CachedSpeech>();

function cacheKey(speaker: string, lang: Lang, text: string): string {
  return `${speaker}\0${lang}\0${text}`;
}

export function clearSpeechCache(): void {
  speechCache.clear();
}

export interface SynthesizeInput {
  text: string;
  lang: Lang;
  voice?: StageVoice;
  cache?: boolean;
  retryDelayMs?: number;
}

export interface SynthesizeResult {
  audioBase64: string;
  mime: string;
  trace: ProductTrace[];
}

export async function synthesizeSpeech(input: SynthesizeInput): Promise<SynthesizeResult> {
  const speaker = input.voice ?? BULBUL_SPEAKERS[input.lang];
  const key = cacheKey(speaker, input.lang, input.text);
  if (input.cache) {
    const hit = speechCache.get(key);
    if (hit) {
      return { audioBase64: hit.audioBase64, mime: hit.mime, trace: [] };
    }
  }

  const { data: response, trace } = await callSarvam(
    {
      product: "Bulbul",
      model: SARVAM_MODELS.tts,
      timeoutMs: DEFAULT_TIMEOUTS_MS.tts,
      retryDelayMs: input.retryDelayMs,
    },
    (client) =>
      client.textToSpeech.convert({
        text: input.text,
        language_code: input.lang,
        model: SARVAM_MODELS.tts,
        speaker,
        output_audio_codec: "wav",
        speech_sample_rate: 22050,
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

  if (input.cache) {
    if (speechCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = speechCache.keys().next().value;
      if (oldestKey !== undefined) {
        speechCache.delete(oldestKey);
      }
    }
    speechCache.set(key, { audioBase64, mime: WAV_MIME });
  }

  return { audioBase64, mime: WAV_MIME, trace: [trace] };
}
