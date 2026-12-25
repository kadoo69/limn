import { PDFDocument } from "pdf-lib";
import { startParseJob } from "@/lib/sarvam/documentAi";
import { handleRouteError, HttpError, jsonOk, readMultipartForm } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import {
  LangSchema,
  MAX_MULTIPART_BYTES,
  MAX_PARSE_PAGES,
  parseOrThrow,
  validateUploadFile,
} from "@/lib/server/validate";
import type { IngestStartResponse } from "@/lib/types";

export const maxDuration = 90;

async function checkPdfPageCount(buffer: Buffer): Promise<void> {
  let pageCount: number;
  try {
    const doc = await PDFDocument.load(buffer, { ignoreEncryption: true, updateMetadata: false });
    pageCount = doc.getPageCount();
  } catch {
    // Let Document AI handle damaged or unsupported PDFs as before.
    return;
  }
  if (pageCount > MAX_PARSE_PAGES) {
    throw new HttpError(422, "TOO_MANY_PAGES", "Each file part must be 20 pages or fewer.");
  }
}

export async function POST(req: Request) {
  try {
    await assertRateLimit(req, "ingestStart");
    const formData = await readMultipartForm(req, MAX_MULTIPART_BYTES);
    const upload = await validateUploadFile(formData.get("file"), "document");
    if (upload.contentType === "application/pdf") {
      await checkPdfPageCount(upload.buffer);
    }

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
      signal: req.signal,
    });

    const response: IngestStartResponse = { jobId, trace: [trace] };
    return jsonOk(response);
  } catch (err) {
    return handleRouteError(err);
  }
}
