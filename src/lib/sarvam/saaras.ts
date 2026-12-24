import "server-only";

import type { SarvamAI } from "sarvamai";
import type { ProductTrace, SpeechLang } from "@/lib/types";
import { callSarvam, DEFAULT_TIMEOUTS_MS, SARVAM_MODELS } from "./client";

const MAX_KEYTERMS = 50;
const MAX_KEYTERM_CHARS = 64;

export interface TranscribeInput {
  file: Buffer | Uint8Array;
  filename: string;
  contentType: string;
  lang: SpeechLang;
  keyterms?: string[];
  retryDelayMs?: number;
  signal?: AbortSignal;
}

export interface TranscribeResult {
  transcript: string;
  languageCode: string | null;
  trace: ProductTrace;
  traces: ProductTrace[];
}

function cleanKeyterms(raw: string[] | undefined): string[] {
  if (!raw) return [];
  const out: string[] = [];
  for (const term of raw) {
    const trimmed = term.trim().slice(0, MAX_KEYTERM_CHARS);
    if (trimmed) out.push(trimmed);
    if (out.length >= MAX_KEYTERMS) break;
  }
  return out;
}

function isRawPcm(contentType: string, filename: string): boolean {
  const lowerMime = contentType.toLowerCase();
  const lowerName = filename.toLowerCase();
  return lowerMime.includes("audio/pcm") || lowerMime.includes("audio/l16") || lowerName.endsWith(".pcm");
}

export async function transcribeAudio(input: TranscribeInput): Promise<TranscribeResult> {
  const isHinglish = input.lang === "hinglish";
  const languageCode: SarvamAI.SpeechToTextLanguage = input.lang === "hinglish" ? "hi-IN" : input.lang;
  const mode: SarvamAI.Mode = isHinglish ? "codemix" : "transcribe";
  const keyterms = cleanKeyterms(input.keyterms);
  const rawPcm = isRawPcm(input.contentType, input.filename);

  const runTranscribe = (targetLang: SarvamAI.SpeechToTextLanguage) =>
    callSarvam(
      {
        product: "Saaras",
        model: SARVAM_MODELS.stt,
        timeoutMs: DEFAULT_TIMEOUTS_MS.stt,
        retryDelayMs: input.retryDelayMs,
        signal: input.signal,
      },
      (client) =>
        client.speechToText.transcribe({
          file: {
            data: input.file,
            filename: input.filename,
            contentType: input.contentType,
          },
          model: SARVAM_MODELS.stt,
          mode,
          language_code: targetLang,
          ...(rawPcm ? { input_audio_codec: "pcm_s16le" as const } : {}),
          ...(keyterms.length > 0 ? { keyterms } : {}),
        }),
    );

  const traces: ProductTrace[] = [];
  let result = await runTranscribe(languageCode);
  traces.push(result.trace);

  // Retry once with auto-detect if the requested language returned nothing.
  if (!(result.data.transcript ?? "").trim()) {
    result = await runTranscribe("unknown");
    traces.push(result.trace);
  }

  return {
    transcript: result.data.transcript ?? "",
    languageCode: result.data.language_code ?? null,
    trace: result.trace,
    traces,
  };
}
