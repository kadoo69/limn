import "server-only";

import type { Lang, ProductTrace } from "@/lib/types";
import { callSarvam, DEFAULT_TIMEOUTS_MS, SARVAM_MODELS } from "./client";

export interface TranslateInput {
  text: string;
  from: Lang;
  to: Lang;
  retryDelayMs?: number;
}

export interface TranslateResult {
  text: string;
  trace: ProductTrace[];
}

export async function translateText(input: TranslateInput): Promise<TranslateResult> {
  if (input.from === input.to) {
    return { text: input.text, trace: [] };
  }

  const { data: response, trace } = await callSarvam(
    {
      product: "Mayura",
      model: SARVAM_MODELS.translate,
      timeoutMs: DEFAULT_TIMEOUTS_MS.translate,
      retryDelayMs: input.retryDelayMs,
    },
    (client) =>
      client.text.translate({
        input: input.text,
        source_language_code: input.from,
        target_language_code: input.to,
        model: SARVAM_MODELS.translate,
        mode: "formal",
      }),
  );

  return {
    text: response.translated_text,
    trace: [trace],
  };
}
