import { compileGraph } from "@/lib/sarvam/llm";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { CompileRequestSchema, parseOrThrow } from "@/lib/server/validate";
import type { CompileResponse } from "@/lib/types";

// 180,000 Devanagari characters need ~540 KB in UTF-8 JSON plus wrapper overhead.
const MAX_BODY_BYTES = 1536 * 1024;

export const maxDuration = 200;

export async function POST(req: Request) {
  try {
    await assertRateLimit(req, "compile");
    const raw = await readJsonBody(req, MAX_BODY_BYTES);
    const body = parseOrThrow(CompileRequestSchema, raw);

    const result: CompileResponse = await compileGraph({
      title: body.title,
      pages: body.pages,
      language: body.language,
      sourceType: body.sourceType,
      signal: req.signal,
    });
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
