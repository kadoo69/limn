import "server-only";

import type { SarvamAI } from "sarvamai";
import type { BookPage, IngestStatusResponse, Lang, ProductTrace } from "@/lib/types";
import { MAX_PARSE_PAGES } from "@/lib/server/validate";
import { callSarvam, DEFAULT_TIMEOUTS_MS, SARVAM_MODELS } from "./client";

const TERMINAL_SUCCESS = new Set(["completed", "partially_completed"]);
const TERMINAL_FAILURE = new Set(["failed", "rejected"]);

export interface StartParseInput {
  file: Buffer | Uint8Array;
  filename: string;
  contentType: string;
  language: Lang;
  idempotencyKey?: string;
  retryDelayMs?: number;
}

export interface StartParseResult {
  jobId: string;
  trace: ProductTrace;
}

export async function startParseJob(input: StartParseInput): Promise<StartParseResult> {
  const { data: response, trace } = await callSarvam(
    {
      product: "Document AI",
      model: SARVAM_MODELS.docAi,
      timeoutMs: DEFAULT_TIMEOUTS_MS.docAi,
      retryDelayMs: input.retryDelayMs,
    },
    (client) =>
      client.docAi.parse({
        file: [
          {
            data: input.file,
            filename: input.filename,
            contentType: input.contentType,
          },
        ],
        // Document AI expects "language" (not "language_code") and "md"/"html"/"json".
        language: input.language,
        output_format: "json",
        ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
      }),
  );

  return { jobId: response.job_id, trace };
}

function cleanBlockText(text: string, layoutTag: string | undefined): string {
  if (layoutTag === "table" && text.includes("<")) {
    return text
      .replace(/<\/(tr|p|div)>/gi, "\n")
      .replace(/<\/(td|th)>/gi, "\t")
      .replace(/<[^>]+>/g, "")
      .replace(/\t\n/g, "\n")
      .trim();
  }
  return text.trim();
}

function extractPages(results: SarvamAI.DocAiParseResults): { pages: BookPage[]; rawPageCount: number } {
  const pages: BookPage[] = [];
  let nextPage = 1;

  for (const doc of results.documents ?? []) {
    const docPages = [...(doc.pages ?? [])].sort((a, b) => (a.page_num ?? 0) - (b.page_num ?? 0));
    for (const page of docPages) {
      const blocks = [...(page.blocks ?? [])].sort(
        (a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0),
      );
      const text = blocks
        .map((block) => (block.text ? cleanBlockText(block.text, block.layout_tag) : ""))
        .filter((chunk) => chunk.length > 0)
        .join("\n\n");
      if (text) {
        pages.push({ page: nextPage, text });
      }
      nextPage += 1;
    }
  }
  return { pages, rawPageCount: nextPage - 1 };
}

export async function getParseJobStatus(
  jobId: string,
  opts: { retryDelayMs?: number } = {},
): Promise<IngestStatusResponse> {
  const { data: statusRes } = await callSarvam(
    {
      product: "Document AI",
      model: SARVAM_MODELS.docAi,
      timeoutMs: DEFAULT_TIMEOUTS_MS.docAi,
      retryDelayMs: opts.retryDelayMs,
    },
    (client) => client.docAi.getStatus(jobId),
  );

  if (TERMINAL_FAILURE.has(statusRes.status)) {
    return {
      status: "failed",
      message: statusRes.error?.message?.trim() || "Document AI could not read this file.",
    };
  }

  if (!TERMINAL_SUCCESS.has(statusRes.status)) {
    const usage = statusRes.usage ?? {};
    return {
      status: "running",
      pagesDone: usage.pages_processed ?? usage.pages_succeeded ?? 0,
      pagesTotal: usage.pages_total ?? usage.pages_source ?? 0,
    };
  }

  const { data: results } = await callSarvam(
    {
      product: "Document AI",
      model: SARVAM_MODELS.docAi,
      timeoutMs: DEFAULT_TIMEOUTS_MS.docAi,
      retryDelayMs: opts.retryDelayMs,
    },
    (client) => client.docAi.getResults(jobId, { format: "json" }),
  );

  if (results.type !== "digitise") {
    return {
      status: "failed",
      message: "Document AI returned an unexpected result type.",
    };
  }

  const { pages, rawPageCount } = extractPages(results);
  if (rawPageCount > MAX_PARSE_PAGES || pages.length > MAX_PARSE_PAGES) {
    return {
      status: "failed",
      message: "Each file part must be 20 pages or fewer.",
    };
  }
  if (pages.length === 0) {
    return {
      status: "failed",
      message: "No readable text was found in this file.",
    };
  }

  return { status: "done", pages };
}
