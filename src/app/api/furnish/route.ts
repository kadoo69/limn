import { furnishBook } from "@/lib/sarvam/furnish";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { FurnishRequestSchema, parseOrThrow } from "@/lib/server/validate";
import type { FurnishResponse } from "@/lib/types";

// As much text as /api/compile takes, and a line for each idea.
const MAX_BODY_BYTES = 1792 * 1024;

export const maxDuration = 150;

export async function POST(req: Request) {
  try {
    await assertRateLimit(req, "furnish");
    const body = parseOrThrow(FurnishRequestSchema, await readJsonBody(req, MAX_BODY_BYTES));
    return jsonOk((await furnishBook(body, req.signal)) satisfies FurnishResponse);
  } catch (err) {
    return handleRouteError(err);
  }
}
