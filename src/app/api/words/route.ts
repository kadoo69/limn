import { findHardWords } from "@/lib/sarvam/words";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { parseOrThrow, WordsRequestSchema } from "@/lib/server/validate";
import type { WordsResponse } from "@/lib/types";

const MAX_BODY_BYTES = 128 * 1024;

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    await assertRateLimit(req, "words");
    const body = parseOrThrow(WordsRequestSchema, await readJsonBody(req, MAX_BODY_BYTES));
    return jsonOk((await findHardWords(body, req.signal)) satisfies WordsResponse);
  } catch (err) {
    return handleRouteError(err);
  }
}
