import { synthesizeSpeech } from "@/lib/sarvam/bulbul";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { isAuthoredText } from "@/lib/server/resolveBook";
import { parseOrThrow, SpeakRequestSchema } from "@/lib/server/validate";
import type { SpeakResponse } from "@/lib/types";

const MAX_BODY_BYTES = 64 * 1024;

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    await assertRateLimit(req, "speak");
    const raw = await readJsonBody(req, MAX_BODY_BYTES);
    const body = parseOrThrow(SpeakRequestSchema, raw);
    // Scenes and sample books say the same lines to everyone. Anything else may hold a reader's own words, so it is not kept.
    const cache = isAuthoredText(body.text);

    const result: SpeakResponse = await synthesizeSpeech({
      text: body.text,
      lang: body.lang,
      voice: body.voice,
      cache,
      signal: req.signal,
    });
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
