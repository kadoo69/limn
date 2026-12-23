import { authoredScript, gateScript } from "@/lib/pen/script";
import { hasApiKey, NoKeyError } from "@/lib/sarvam/client";
import { planPen } from "@/lib/sarvam/llm";
import { handleRouteError, HttpError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { resolveBook } from "@/lib/server/resolveBook";
import { AskRequestSchema, parseOrThrow } from "@/lib/server/validate";
import type { AskResponse } from "@/lib/types";

const MAX_BODY_BYTES = 1024 * 1024;

export async function POST(req: Request) {
  try {
    assertRateLimit(req, "ask");
    const raw = await readJsonBody(req, MAX_BODY_BYTES);
    const body = parseOrThrow(AskRequestSchema, raw);
    const book = resolveBook(body.ref);

    if (body.session.bookId !== book.id) {
      throw new HttpError(400, "BOOK_MISMATCH", "Session state does not match the selected book.");
    }

    const ctx = {
      graph: book,
      session: body.session,
      action: body.session.currentAction,
      nodeId: body.session.currentNodeId,
    };

    if (!hasApiKey()) {
      const response: AskResponse = {
        script: authoredScript(ctx),
        trace: [],
      };
      return jsonOk(response);
    }

    try {
      const { raw: planRaw, trace } = await planPen({
        book,
        session: body.session,
        lang: body.lang,
      });
      const script = gateScript(planRaw, ctx);
      const response: AskResponse = { script, trace: [trace] };
      return jsonOk(response);
    } catch (err) {
      if (err instanceof NoKeyError) {
        return jsonOk<AskResponse>({
          script: authoredScript(ctx),
          trace: [],
        });
      }
      throw err;
    }
  } catch (err) {
    return handleRouteError(err);
  }
}
