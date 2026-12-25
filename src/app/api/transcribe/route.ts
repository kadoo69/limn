import { transcribeAudio } from "@/lib/sarvam/saaras";
import { handleRouteError, HttpError, jsonOk, readMultipartForm } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import {
  KeytermsSchema,
  MAX_MULTIPART_BYTES,
  parseOrThrow,
  SpeechLangSchema,
  validateUploadFile,
} from "@/lib/server/validate";
import type { TranscribeResponse } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    await assertRateLimit(req, "transcribe");
    const formData = await readMultipartForm(req, MAX_MULTIPART_BYTES);
    const upload = await validateUploadFile(formData.get("file"), "audio");

    const rawLang = formData.get("lang");
    const lang = parseOrThrow(SpeechLangSchema, typeof rawLang === "string" && rawLang ? rawLang : "en-IN");

    let keyterms: string[] | undefined;
    const rawKeyterms = formData.get("keyterms");
    if (typeof rawKeyterms === "string" && rawKeyterms.trim().length > 0) {
      let decoded: unknown;
      try {
        decoded = JSON.parse(rawKeyterms) as unknown;
      } catch {
        throw new HttpError(400, "INVALID_INPUT", "keyterms must be a JSON array of strings.");
      }
      keyterms = parseOrThrow(KeytermsSchema, decoded);
    }

    const result = await transcribeAudio({
      file: upload.buffer,
      filename: upload.filename,
      contentType: upload.contentType,
      lang,
      keyterms,
      signal: req.signal,
    });

    const response: TranscribeResponse = {
      transcript: result.transcript,
      languageCode: result.languageCode,
      trace: result.traces,
    };
    return jsonOk(response);
  } catch (err) {
    return handleRouteError(err);
  }
}
