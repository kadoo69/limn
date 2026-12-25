import "server-only";

import type { Lang, ProductTrace } from "@/lib/types";
import { callSarvam, DEFAULT_TIMEOUTS_MS, SARVAM_MODELS } from "./client";

/** Two vowel signs in a row, or one after a halant, is not a word in any Devanagari language. */
const BROKEN_WORD = /[ा-ौ]{2}|्[ा-ौ]/;

export interface TranslateInput {
  text: string;
  from?: Lang | "auto";
  to: Lang;
  retryDelayMs?: number;
  signal?: AbortSignal;
}

export interface TranslateResult {
  text: string;
  trace: ProductTrace[];
}

export async function translateText(input: TranslateInput): Promise<TranslateResult> {
  if (input.from && input.from !== "auto" && input.from === input.to) {
    return { text: input.text, trace: [] };
  }

  const first = await ask(input, "formal");
  if (!BROKEN_WORD.test(first.text.normalize("NFC"))) return first;
  // Mayura now and then prints a misspelt word. Its everyday style words the line differently, which clears it.
  const second = await ask(input, "modern-colloquial").catch(() => null);
  if (!second) return first;
  const trace = [...first.trace, ...second.trace];
  return { text: BROKEN_WORD.test(second.text.normalize("NFC")) ? first.text : second.text, trace };
}

async function ask(input: TranslateInput, mode: "formal" | "modern-colloquial"): Promise<TranslateResult> {
  const { data: response, trace } = await callSarvam(
    {
      product: "Mayura",
      model: SARVAM_MODELS.translate,
      timeoutMs: DEFAULT_TIMEOUTS_MS.translate,
      retryDelayMs: input.retryDelayMs,
      signal: input.signal,
    },
    (client) =>
      client.text.translate({
        input: input.text,
        source_language_code: input.from ?? "auto",
        target_language_code: input.to,
        model: SARVAM_MODELS.translate,
        mode,
      }),
  );

  return {
    text: response.translated_text,
    trace: [trace],
  };
}
