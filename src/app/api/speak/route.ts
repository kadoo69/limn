import { synthesizeSpeech } from "@/lib/sarvam/bulbul";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { isSampleAuthoredQuestion } from "@/lib/server/resolveBook";
import { parseOrThrow, SpeakRequestSchema } from "@/lib/server/validate";
import type { SpeakResponse } from "@/lib/types";

const MAX_BODY_BYTES = 64 * 1024;

export async function POST(req: Request) {
  try {
    assertRateLimit(req, "speak");
    const raw = await readJsonBody(req, MAX_BODY_BYTES);
    const body = parseOrThrow(SpeakRequestSchema, raw);
    // The same scene is played again and again, always with the same lines.
    const cache = body.voice !== undefined || isSampleAuthoredQuestion(body.text);

    const result: SpeakResponse = await synthesizeSpeech({
      text: body.text,
      lang: body.lang,
      voice: body.voice,
      cache,
    });
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
