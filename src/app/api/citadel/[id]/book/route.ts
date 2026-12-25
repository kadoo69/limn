import { hashOf, readSharedBook } from "@/lib/server/citadel/people";
import { handleRouteError, jsonOk } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertRateLimit(req, "citadelRead");
    return jsonOk(await readSharedBook((await params).id, hashOf(req)));
  } catch (err) {
    return handleRouteError(err);
  }
}
