import { translateNote } from "@/lib/sarvam/note";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { NoteRequestSchema, parseOrThrow } from "@/lib/server/validate";
import type { NoteResponse } from "@/lib/types";

const MAX_BODY_BYTES = 16 * 1024;

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    await assertRateLimit(req, "note");
    const raw = await readJsonBody(req, MAX_BODY_BYTES);
    const body = parseOrThrow(NoteRequestSchema, raw);

    const result: NoteResponse = await translateNote({
      text: body.text,
      line: body.line,
      to: body.to,
      signal: req.signal,
    });
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
