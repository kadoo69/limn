import { translateText } from "@/lib/sarvam/translate";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { parseOrThrow, TranslateRequestSchema } from "@/lib/server/validate";
import type { TranslateResponse } from "@/lib/types";

const MAX_BODY_BYTES = 64 * 1024;

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    await assertRateLimit(req, "translate");
    const raw = await readJsonBody(req, MAX_BODY_BYTES);
    const body = parseOrThrow(TranslateRequestSchema, raw);

    const result: TranslateResponse = await translateText({
      text: body.text,
      from: body.from,
      to: body.to,
      signal: req.signal,
    });
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
