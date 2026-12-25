import { follow } from "@/lib/sarvam/prism";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { resolveBook } from "@/lib/server/resolveBook";
import { FollowRequestSchema, parseOrThrow } from "@/lib/server/validate";
import type { FollowResponse } from "@/lib/types";

const MAX_BODY_BYTES = 512 * 1024;

export async function POST(req: Request) {
  try {
    await assertRateLimit(req, "follow");
    const raw = await readJsonBody(req, MAX_BODY_BYTES);
    const body = parseOrThrow(FollowRequestSchema, raw);
    const book = resolveBook(body.ref);

    const result: FollowResponse = await follow({
      book,
      window: body.window,
      topicId: body.topicId ?? null,
      signal: req.signal,
    });
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
