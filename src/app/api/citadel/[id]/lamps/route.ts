import { hashOf, putLamps } from "@/lib/server/citadel/people";
import { MAX_BODY_BYTES, PutLampsSchema } from "@/lib/server/citadel/validate";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { parseOrThrow } from "@/lib/server/validate";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertRateLimit(req, "citadelWrite");
    const hash = hashOf(req);
    const body = parseOrThrow(PutLampsSchema, await readJsonBody(req, MAX_BODY_BYTES));
    return jsonOk(await putLamps((await params).id, hash, body.lamps));
  } catch (err) {
    return handleRouteError(err);
  }
}
