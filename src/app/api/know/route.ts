import { markKnown } from "@/lib/sarvam/match";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { resolveBook } from "@/lib/server/resolveBook";
import { KnowRequestSchema, parseOrThrow } from "@/lib/server/validate";

const MAX_BODY_BYTES = 1024 * 1024;

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    await assertRateLimit(req, "know");
    const body = parseOrThrow(KnowRequestSchema, await readJsonBody(req, MAX_BODY_BYTES));
    return jsonOk(await markKnown(resolveBook(body.ref), body.text, req.signal));
  } catch (err) {
    return handleRouteError(err);
  }
}
