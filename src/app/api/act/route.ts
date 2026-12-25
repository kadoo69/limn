import { detectAct } from "@/lib/sarvam/act";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { resolveBook } from "@/lib/server/resolveBook";
import { ActRequestSchema, parseOrThrow } from "@/lib/server/validate";
import type { ActRequest, ActResponse } from "@/lib/types";

const MAX_BODY_BYTES = 512 * 1024;

export async function POST(req: Request) {
  try {
    await assertRateLimit(req, "act");
    const raw = await readJsonBody(req, MAX_BODY_BYTES);
    const body: ActRequest = parseOrThrow(ActRequestSchema, raw);
    const book = resolveBook(body.ref);

    const result: ActResponse = await detectAct({
      book,
      text: body.text,
      currentNodeId: body.currentNodeId,
      topicId: body.topicId ?? null,
      signal: req.signal,
    });
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
