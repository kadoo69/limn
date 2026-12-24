import { answerBack } from "@/lib/sarvam/match";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { listBooks } from "@/lib/server/resolveBook";
import { AnswerBackRequestSchema, parseOrThrow } from "@/lib/server/validate";

const MAX_BODY_BYTES = 16 * 1024;

export async function POST(req: Request) {
  try {
    assertRateLimit(req, "answer");
    const body = parseOrThrow(AnswerBackRequestSchema, await readJsonBody(req, MAX_BODY_BYTES));
    return jsonOk(await answerBack(listBooks(), body.text));
  } catch (err) {
    return handleRouteError(err);
  }
}
