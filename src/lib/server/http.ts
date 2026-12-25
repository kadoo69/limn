import "server-only";

import { NextResponse } from "next/server";
import { NoKeyError, OutOfCreditError, SarvamRequestError, SarvamTimeoutError } from "@/lib/sarvam/client";

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly headers?: Record<string, string>;

  constructor(status: number, code: string, message: string, headers?: Record<string, string>) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

export function jsonOk<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function jsonError(
  status: number,
  code: string,
  message: string,
  extraHeaders?: Record<string, string>,
): NextResponse {
  return NextResponse.json(
    { error: { code, message } },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(extraHeaders ?? {}),
      },
    },
  );
}

export function getClientIp(req: Request): string {
  if (process.env.VERCEL) {
    // Vercel overwrites this header at the edge, so callers cannot forge it.
    const vercelIp = req.headers.get("x-vercel-forwarded-for")?.split(",").pop()?.trim();
    if (vercelIp) return vercelIp;
    const realIp = req.headers.get("x-real-ip")?.trim();
    if (realIp) return realIp;
    return "unknown";
  }
  // The last address was added by the proxy nearest to us. Anything before it is whatever the caller wrote.
  const nearest = req.headers.get("x-forwarded-for")?.split(",").pop()?.trim();
  if (nearest) return nearest;
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export async function readJsonBody(req: Request, maxBytes: number): Promise<unknown> {
  const contentLength = req.headers.get("content-length");
  if (contentLength) {
    const parsedLength = Number(contentLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      throw new HttpError(413, "PAYLOAD_TOO_LARGE", "Request body is too large.");
    }
  }

  let raw: string;
  try {
    raw = await req.text();
  } catch {
    throw new HttpError(400, "INVALID_BODY", "Could not read the request body.");
  }

  if (Buffer.byteLength(raw, "utf8") > maxBytes) {
    throw new HttpError(413, "PAYLOAD_TOO_LARGE", "Request body is too large.");
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new HttpError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
}

export async function readMultipartForm(req: Request, maxBytes: number): Promise<FormData> {
  const contentLength = req.headers.get("content-length");
  if (contentLength) {
    const parsedLength = Number(contentLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      throw new HttpError(413, "FILE_TOO_LARGE", "Files must be 4 MB or smaller.");
    }
  }
  try {
    return await req.formData();
  } catch {
    throw new HttpError(400, "INVALID_FORM", "Request must be valid multipart form data.");
  }
}

export function upstreamFallbackReason(err: unknown, label: "Planner" | "Explainer"): string {
  if (err instanceof SarvamTimeoutError) {
    return `${label} timed out, so the checked fallback was used.`;
  }
  if (err instanceof OutOfCreditError) {
    return `Sarvam credits are empty, so the checked fallback was used.`;
  }
  if (err instanceof SarvamRequestError) {
    if (err.status === 429) {
      return `${label} was rate limited, so the checked fallback was used.`;
    }
    if (err.code === "INVALID_MODEL_OUTPUT") {
      return `${label} returned unusable output, so the checked fallback was used.`;
    }
    if (err.status >= 500) {
      return `${label} was unavailable, so the checked fallback was used.`;
    }
    return `${label} could not run, so the checked fallback was used.`;
  }
  return `${label} failed, so the checked fallback was used.`;
}

export function handleRouteError(err: unknown): NextResponse {
  if (err instanceof HttpError) {
    return jsonError(err.status, err.code, err.message, err.headers);
  }
  if (err instanceof NoKeyError) {
    return jsonError(503, err.code, err.message);
  }
  if (err instanceof OutOfCreditError) {
    return jsonError(402, err.code, err.message);
  }
  if (err instanceof SarvamTimeoutError) {
    return jsonError(504, err.code, err.message);
  }
  if (err instanceof SarvamRequestError) {
    return jsonError(err.status, err.code, err.message);
  }
  const label = err instanceof Error ? err.name : "UnknownError";
  console.error(`[api] Unexpected ${label}`);
  return jsonError(500, "INTERNAL_ERROR", "Something went wrong on the server.");
}
