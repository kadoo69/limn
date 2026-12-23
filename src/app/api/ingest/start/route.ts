import { startParseJob } from "@/lib/sarvam/documentAi";
import { handleRouteError, jsonOk, readMultipartForm } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import {
  LangSchema,
  MAX_MULTIPART_BYTES,
  parseOrThrow,
  validateUploadFile,
} from "@/lib/server/validate";
import type { IngestStartResponse } from "@/lib/types";

export async function POST(req: Request) {
  try {
    assertRateLimit(req, "ingestStart");
    const formData = await readMultipartForm(req, MAX_MULTIPART_BYTES);
    const upload = await validateUploadFile(formData.get("file"), "document");

    const rawLang = formData.get("language");
    const language = parseOrThrow(
      LangSchema,
      typeof rawLang === "string" && rawLang ? rawLang : "en-IN",
    );

    const rawIdem = req.headers.get("idempotency-key")?.trim();
    const idempotencyKey =
      rawIdem && /^[A-Za-z0-9_-]{8,128}$/.test(rawIdem) ? rawIdem : undefined;

    const { jobId, trace } = await startParseJob({
      file: upload.buffer,
      filename: upload.filename,
      contentType: upload.contentType,
      language,
      idempotencyKey,
    });

    const response: IngestStartResponse = { jobId, trace: [trace] };
    return jsonOk(response);
  } catch (err) {
    return handleRouteError(err);
  }
}
