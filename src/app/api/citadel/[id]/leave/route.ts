import { hashOf, leaveCitadel } from "@/lib/server/citadel/people";
import { handleRouteError, jsonOk } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertRateLimit(req, "citadelWrite");
    return jsonOk(await leaveCitadel((await params).id, hashOf(req)));
  } catch (err) {
    return handleRouteError(err);
  }
}
