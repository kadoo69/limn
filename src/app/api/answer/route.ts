import { answerBack } from "@/lib/sarvam/match";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { SAYINGS } from "@/lib/sayings";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { listBooks } from "@/lib/server/resolveBook";
import { AnswerBackRequestSchema, parseOrThrow } from "@/lib/server/validate";
import type { AnswerBackResponse } from "@/lib/types";

const MAX_BODY_BYTES = 32 * 1024;

export const maxDuration = 60;
/** The shelf does not change while the server runs, so Home's own sayings are asked once. A reader's words and books are never kept. */
const kept = new Map<string, AnswerBackResponse>();

export async function POST(req: Request) {
  try {
    const body = parseOrThrow(AnswerBackRequestSchema, await readJsonBody(req, MAX_BODY_BYTES));
    const key = body.text.trim();
    const own = body.own ?? [];
    const hasOwn = own.length > 0;
    const before = hasOwn ? undefined : kept.get(key);
    // No product was asked this time, so the record of calls is empty.
    if (before) return jsonOk({ ...before, trace: [] });
    await assertRateLimit(req, "answer");
    const answer = await answerBack(listBooks(), body.text, req.signal, own);
    if (!hasOwn && SAYINGS.includes(key)) kept.set(key, answer);
    return jsonOk(answer);
  } catch (err) {
    return handleRouteError(err);
  }
}
