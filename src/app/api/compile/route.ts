import { compileGraph } from "@/lib/sarvam/llm";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { CompileRequestSchema, parseOrThrow } from "@/lib/server/validate";
import type { CompileResponse } from "@/lib/types";

const MAX_BODY_BYTES = 512 * 1024;

export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    assertRateLimit(req, "compile");
    const raw = await readJsonBody(req, MAX_BODY_BYTES);
    const body = parseOrThrow(CompileRequestSchema, raw);

    const result: CompileResponse = await compileGraph({
      title: body.title,
      pages: body.pages,
      language: body.language,
      sourceType: body.sourceType,
    });
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
