import { answerBack } from "@/lib/sarvam/match";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { listBooks } from "@/lib/server/resolveBook";
import { AnswerBackRequestSchema, parseOrThrow } from "@/lib/server/validate";
import type { AnswerBackResponse } from "@/lib/types";

const MAX_BODY_BYTES = 16 * 1024;
/** The shelf does not change while the server runs, so the same words get the same answer without asking twice. */
const MAX_KEPT = 300;
const kept = new Map<string, AnswerBackResponse>();

export async function POST(req: Request) {
  try {
    const body = parseOrThrow(AnswerBackRequestSchema, await readJsonBody(req, MAX_BODY_BYTES));
    const key = body.text.trim().toLowerCase();
    const before = kept.get(key);
    // No product was asked this time, so the record of calls is empty.
    if (before) return jsonOk({ ...before, trace: [] });
    assertRateLimit(req, "answer");
    const answer = await answerBack(listBooks(), body.text);
    kept.set(key, answer);
    if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value as string);
    return jsonOk(answer);
  } catch (err) {
    return handleRouteError(err);
  }
}
