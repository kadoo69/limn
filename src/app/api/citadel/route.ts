import { MAX_SHARED_BOOK_BYTES } from "@/lib/citadel/types";
import { makeCitadel } from "@/lib/server/citadel/people";
import { MAX_MAKE_BODY_BYTES, MakeCitadelSchema } from "@/lib/server/citadel/validate";
import { handleRouteError, HttpError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { parseOrThrow } from "@/lib/server/validate";

export async function POST(req: Request) {
  try {
    await assertRateLimit(req, "citadelMake");
    const raw = await readJsonBody(req, MAX_MAKE_BODY_BYTES);
    if (typeof raw === "object" && raw !== null && "book" in raw) {
      const bytes = Buffer.byteLength(JSON.stringify((raw as { book: unknown }).book ?? null), "utf8");
      if (bytes > MAX_SHARED_BOOK_BYTES) {
        throw new HttpError(413, "BOOK_TOO_LARGE", "This book is too big to share.");
      }
    }
    const body = parseOrThrow(MakeCitadelSchema, raw);
    return jsonOk(await makeCitadel(body), 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
