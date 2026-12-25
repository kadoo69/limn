import { hashOf, putPlace } from "@/lib/server/citadel/people";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { MAX_PLACE_BODY_BYTES, PlaceSchema } from "@/lib/server/together/validate";
import { parseOrThrow } from "@/lib/server/validate";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertRateLimit(req, "togetherPlace");
    const hash = hashOf(req);
    const body = parseOrThrow(PlaceSchema, await readJsonBody(req, MAX_PLACE_BODY_BYTES));
    return jsonOk(await putPlace((await params).id, hash, body));
  } catch (err) {
    return handleRouteError(err);
  }
}
