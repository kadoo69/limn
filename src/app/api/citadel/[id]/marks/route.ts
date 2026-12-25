import { hashOf, putMarks, readPage } from "@/lib/server/citadel/people";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { MarksChangeSchema, MAX_MARK_BODY_BYTES } from "@/lib/server/together/validate";
import { parseOrThrow } from "@/lib/server/validate";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertRateLimit(req, "citadelRead");
    return jsonOk(await readPage((await params).id, hashOf(req)));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertRateLimit(req, "togetherMarks");
    const hash = hashOf(req);
    const body = parseOrThrow(MarksChangeSchema, await readJsonBody(req, MAX_MARK_BODY_BYTES));
    return jsonOk(await putMarks((await params).id, hash, body));
  } catch (err) {
    return handleRouteError(err);
  }
}
