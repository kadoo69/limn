import { makeCitadel } from "@/lib/server/citadel/people";
import { MAX_BODY_BYTES, MakeCitadelSchema } from "@/lib/server/citadel/validate";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { parseOrThrow } from "@/lib/server/validate";

export async function POST(req: Request) {
  try {
    await assertRateLimit(req, "citadelMake");
    const { bookId } = parseOrThrow(MakeCitadelSchema, await readJsonBody(req, MAX_BODY_BYTES));
    return jsonOk(await makeCitadel(bookId), 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
