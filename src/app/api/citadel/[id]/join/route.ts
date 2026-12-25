import { hashOf, invitationTo, joinCitadel } from "@/lib/server/citadel/people";
import { JoinCitadelSchema, MAX_BODY_BYTES } from "@/lib/server/citadel/validate";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { parseOrThrow } from "@/lib/server/validate";

/** What the link leads to, for somebody who has not come in yet. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertRateLimit(req, "citadelRead");
    return jsonOk(await invitationTo((await params).id));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertRateLimit(req, "citadelJoin");
    const hash = hashOf(req);
    const body = parseOrThrow(JoinCitadelSchema, await readJsonBody(req, MAX_BODY_BYTES));
    return jsonOk(await joinCitadel((await params).id, hash, body));
  } catch (err) {
    return handleRouteError(err);
  }
}
