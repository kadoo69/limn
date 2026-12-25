import "server-only";

import type { SarvamAI } from "sarvamai";
import type {
  BookPage,
  IngestStatusResponse,
  Lang,
  PageBlock,
  ProductTrace,
  TextRange,
} from "@/lib/types";
import { MAX_PARSE_PAGES, MAX_TABLE_CELLS_PER_PAGE } from "@/lib/server/validate";
import { callSarvam, DEFAULT_TIMEOUTS_MS, SARVAM_MODELS } from "./client";

const FAILED_PAGE = /fail|error|reject/i;
const TERMINAL_SUCCESS = new Set(["completed", "partially_completed"]);
const TERMINAL_FAILURE = new Set(["failed", "rejected"]);

const IGNORED_TAGS = new Set([
  "header",
  "page-header",
  "running-header",
  "running-head",
  "footer",
  "page-footer",
  "running-footer",
  "running-foot",
  "page-number",
  "page-no",
  "page-num",
  "pagenumber",
  "folio",
  "footnote-mark",
  "footnote-marker",
  "footnote-ref",
]);
/** Footnotes and captions move to the end of their page so they never split a sentence. */
const NOTE_TAGS = new Set([
  "footnote",
  "foot-note",
  "endnote",
  "end-note",
  "note",
  "caption",
  "figure-caption",
  "table-caption",
  "image-caption",
  "figcaption",
  "margin-note",
  "marginalia",
]);
const LEVEL_1_TAGS = new Set(["title", "doc-title", "document-title", "h1", "heading-1"]);
const LEVEL_2_TAGS = new Set(["section-title", "section-header", "heading", "heading-2", "h2", "headline"]);
const LEVEL_3_TAGS = new Set([
  "sub-heading",
  "subheading",
  "subtitle",
  "sub-title",
  "subsection-title",
  "heading-3",
  "h3",
  "heading-4",
  "h4",
  "heading-5",
  "h5",
  "heading-6",
  "h6",
]);
const LIST_TAGS = new Set(["list", "list-item", "bullet", "bullet-list", "numbered-list", "ordered-list"]);

const TABLE_CORNER =
  /^(?:s\.?\s*no\.?|features?|propert(?:y|ies)|parameters?|points?|aspects?|basis|characters?|characteristics?|criteri(?:a|on)|differences?|particulars?|variables?|attributes?|category|type|विशेषता|आधार|बिंदु|गुण)\b/i;
const BULLET = /^\s*[-•*]\s+/;

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  ndash: "\u2013",
  mdash: "\u2014",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201C",
  rdquo: "\u201D",
  hellip: "\u2026",
  plusmn: "\u00B1",
  times: "\u00D7",
  divide: "\u00F7",
  le: "\u2264",
  ge: "\u2265",
  ne: "\u2260",
  alpha: "\u03B1",
  beta: "\u03B2",
  gamma: "\u03B3",
  delta: "\u03B4",
  mu: "\u03BC",
  deg: "\u00B0",
};

export interface RawDocBlock {
  text?: string;
  layout_tag?: string;
  reading_order?: number;
}

export interface StartParseInput {
  file: Buffer | Uint8Array;
  filename: string;
  contentType: string;
  language: Lang;
  idempotencyKey?: string;
  retryDelayMs?: number;
  signal?: AbortSignal;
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
      signal: input.signal,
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

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&#([0-9]+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&([a-z]+);/gi, (full, name: string) => {
      const key = name.toLowerCase();
      if (key === "amp") return full;
      return NAMED_ENTITIES[key] ?? full;
    })
    .replace(/&amp;/gi, "&");
}

function mergeHyphenatedBreaks(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/([\p{L}\p{M}])[-\u2010\u00AD][ \t]*\n[ \t]*([\p{L}\p{M}])/gu, "$1$2")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

const UNIT_ABBREV = /^(?:cm|mm|km|dm|nm|um|ft|yd|in|mi|sq|ha|mg|kg|ml|cc)$/i;
const INLINE_FOOTNOTE_SUP =
  /([\p{L}\p{M}]{2,}|[.,;:!?\u0964\u0965"'\u201D\u2019)\]])<sup\b[^>]*>\s*(?:\[\d{1,3}\]|\d{1,3}|[*\u2020\u2021\u00A7])\s*<\/sup>/giu;

function stripTagsToPlainText(html: string, collapseNewlines: boolean): string {
  const spaced = html
    .replace(INLINE_FOOTNOTE_SUP, (full, before: string) => (UNIT_ABBREV.test(before) ? full : before))
    .replace(/<br\s*\/?>/gi, collapseNewlines ? " " : "\n")
    .replace(/<\/(?:p|div|li|tr)>/gi, collapseNewlines ? " " : "\n")
    .replace(/<\/(?:td|th)>/gi, " ")
    .replace(/<[^>]+>/g, "");
  const decoded = mergeHyphenatedBreaks(decodeHtmlEntities(spaced));
  return collapseNewlines ? decoded.replace(/\s+/g, " ").trim() : decoded;
}

function readSpanAttr(attrs: string, name: "colspan" | "rowspan"): number {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"(\\d+)"|'(\\d+)'|(\\d+))`, "i");
  const match = re.exec(attrs);
  const raw = match?.[1] ?? match?.[2] ?? match?.[3];
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(20, parsed);
}

function parseHtmlTable(html: string): { rows: string[][]; headerRow: boolean } | null {
  const theadMatch = /<thead\b[^>]*>([\s\S]*?)<\/thead>/i.exec(html);
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  const trMatches: { index: number; inner: string }[] = [];
  let trMatch: RegExpExecArray | null;
  while ((trMatch = trRegex.exec(html)) !== null) {
    trMatches.push({ index: trMatch.index, inner: trMatch[1] });
  }
  if (trMatches.length === 0) return null;

  const theadEnd = theadMatch ? theadMatch.index + theadMatch[0].length : -1;
  const grid: (string | undefined)[][] = [];
  let maxCols = 0;
  let nonEmptyCells = 0;
  let firstRowHasTh = false;
  let firstRowInThead = false;

  for (let r = 0; r < trMatches.length; r += 1) {
    const tr = trMatches[r];
    if (r === 0 && theadMatch && tr.index >= theadMatch.index && tr.index < theadEnd) {
      firstRowInThead = true;
    }
    if (!grid[r]) grid[r] = [];
    const cellRegex = /<(th|td)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
    let col = 0;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRegex.exec(tr.inner)) !== null) {
      while (grid[r][col] !== undefined) col += 1;
      const tag = cellMatch[1].toLowerCase();
      const attrs = cellMatch[2] ?? "";
      const text = stripTagsToPlainText(cellMatch[3] ?? "", true);
      if (text) nonEmptyCells += 1;
      if (r === 0 && tag === "th") firstRowHasTh = true;

      const colspan = readSpanAttr(attrs, "colspan");
      const rowspan = readSpanAttr(attrs, "rowspan");
      for (let dr = 0; dr < rowspan; dr += 1) {
        const targetRow = r + dr;
        if (!grid[targetRow]) grid[targetRow] = [];
        for (let dc = 0; dc < colspan; dc += 1) {
          const targetCol = col + dc;
          if (grid[targetRow][targetCol] === undefined) {
            grid[targetRow][targetCol] = dr === 0 && dc === 0 ? text : "";
          }
        }
      }
      col += colspan;
      if (col > maxCols) maxCols = col;
    }
    if (grid[r].length > maxCols) maxCols = grid[r].length;
  }

  if (nonEmptyCells === 0 || maxCols === 0) return null;
  const rows = grid.map((row) =>
    Array.from({ length: maxCols }, (_, col) => (row[col] ?? "").replace(/[\t\r\n]+/g, " ").trim()),
  );
  const totalCells = rows.length * maxCols;
  if (totalCells > MAX_TABLE_CELLS_PER_PAGE) return null;

  // Document AI often sends plain cells for the header, so a label such as "Feature" also marks one.
  const [corner, ...labels] = rows[0];
  const looksLikeHeader = rows.length > 1 && labels.length > 0 && labels.every(Boolean) && (corner === "" || TABLE_CORNER.test(corner));
  return { rows, headerRow: firstRowInThead || firstRowHasTh || looksLikeHeader };
}

function normalizeTag(rawTag: string | undefined): string {
  return (rawTag ?? "").trim().toLowerCase().replace(/[\s_]+/g, "-");
}

function headingLevelFor(tag: string): 1 | 2 | 3 | null {
  if (LEVEL_1_TAGS.has(tag)) return 1;
  if (LEVEL_2_TAGS.has(tag)) return 2;
  if (LEVEL_3_TAGS.has(tag)) return 3;
  return null;
}

function extractListItems(raw: string): string[] {
  if (/<li\b/i.test(raw)) {
    const items: string[] = [];
    const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
    let match: RegExpExecArray | null;
    while ((match = liRegex.exec(raw)) !== null) {
      const text = stripTagsToPlainText(match[1], true);
      if (text) items.push(text);
    }
    if (items.length > 0) return items;
  }
  return mergeHyphenatedBreaks(raw)
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line) => line.length > 0);
}

/** Builds plain page text alongside non-overlapping [start, end) ranges for blocks, list items, and table cells. */
export function buildPageLayout(rawBlocks: RawDocBlock[]): { text: string; blocks: PageBlock[] } {
  const ordered = rawBlocks
    .map((block, index) => ({ block, index }))
    .sort((a, b) => (a.block.reading_order ?? 0) - (b.block.reading_order ?? 0) || a.index - b.index)
    .map((entry) => entry.block);

  const chunks: string[] = [];
  const blocks: PageBlock[] = [];
  let cursor = 0;
  let pendingListItems: string[] = [];
  const pendingNotes: string[] = [];

  const appendSeparator = () => {
    if (chunks.length > 0) {
      chunks.push("\n\n");
      cursor += 2;
    }
  };

  const flushList = () => {
    if (pendingListItems.length === 0) return;
    appendSeparator();
    const blockStart = cursor;
    const itemRanges: TextRange[] = [];
    for (let i = 0; i < pendingListItems.length; i += 1) {
      if (i > 0) {
        chunks.push("\n");
        cursor += 1;
      }
      const item = pendingListItems[i];
      const itemStart = cursor;
      chunks.push(item);
      cursor += item.length;
      itemRanges.push([itemStart, cursor]);
    }
    blocks.push({ kind: "list", range: [blockStart, cursor], items: itemRanges });
    pendingListItems = [];
  };

  for (const block of ordered) {
    const rawText = block.text ?? "";
    if (!rawText.trim()) continue;
    const tag = normalizeTag(block.layout_tag);
    if (IGNORED_TAGS.has(tag)) continue;

    if (NOTE_TAGS.has(tag)) {
      const noteText = rawText.includes("<") ? stripTagsToPlainText(rawText, false) : mergeHyphenatedBreaks(rawText);
      if (noteText) pendingNotes.push(noteText);
      continue;
    }

    if (LIST_TAGS.has(tag)) {
      const items = tag === "list-item" || tag === "bullet"
        ? [stripTagsToPlainText(rawText, true)].filter((item) => item.length > 0)
        : extractListItems(rawText);
      if (items.length > 0) {
        pendingListItems.push(...items);
        continue;
      }
    }

    // Bullets often arrive as plain paragraphs that still carry the marker.
    if (tag !== "table" && headingLevelFor(tag) === null && !rawText.includes("<") && BULLET.test(rawText)) {
      const items = mergeHyphenatedBreaks(rawText)
        .split(/\n(?=\s*[-•*]\s)/)
        .map((item) => item.replace(BULLET, "").replace(/\s+/g, " ").trim())
        .filter((item) => item.length > 0);
      pendingListItems.push(...items);
      continue;
    }

    flushList();

    const looksLikeTable = tag === "table" || /<table\b/i.test(rawText);
    if (looksLikeTable && rawText.includes("<")) {
      const table = parseHtmlTable(rawText);
      if (table) {
        appendSeparator();
        const blockStart = cursor;
        const rowRanges: TextRange[][] = [];
        for (let r = 0; r < table.rows.length; r += 1) {
          if (r > 0) {
            chunks.push("\n");
            cursor += 1;
          }
          const cells = table.rows[r];
          const cellRanges: TextRange[] = [];
          for (let c = 0; c < cells.length; c += 1) {
            if (c > 0) {
              chunks.push("\t");
              cursor += 1;
            }
            const cellText = cells[c];
            const cellStart = cursor;
            chunks.push(cellText);
            cursor += cellText.length;
            cellRanges.push([cellStart, cursor]);
          }
          rowRanges.push(cellRanges);
        }
        blocks.push({
          kind: "table",
          range: [blockStart, cursor],
          rows: rowRanges,
          headerRow: table.headerRow,
        });
        continue;
      }
      // Fall back to plain text if HTML table parsing fails.
      const fallbackText = stripTagsToPlainText(rawText, false);
      if (fallbackText) {
        appendSeparator();
        const start = cursor;
        chunks.push(fallbackText);
        cursor += fallbackText.length;
        blocks.push({ kind: "text", range: [start, cursor] });
      }
      continue;
    }

    const level = headingLevelFor(tag);
    if (level !== null) {
      const headingText = stripTagsToPlainText(rawText, true);
      if (!headingText) continue;
      appendSeparator();
      const start = cursor;
      chunks.push(headingText);
      cursor += headingText.length;
      blocks.push({ kind: "heading", range: [start, cursor], level });
      continue;
    }

    const bodyText = rawText.includes("<") ? stripTagsToPlainText(rawText, false) : mergeHyphenatedBreaks(rawText);
    if (!bodyText) continue;
    appendSeparator();
    const start = cursor;
    chunks.push(bodyText);
    cursor += bodyText.length;
    blocks.push({ kind: "text", range: [start, cursor] });
  }

  flushList();
  for (const noteText of pendingNotes) {
    appendSeparator();
    const start = cursor;
    chunks.push(noteText);
    cursor += noteText.length;
    blocks.push({ kind: "note", range: [start, cursor] });
  }
  return { text: chunks.join(""), blocks };
}

/** Pages keep the number they have in the file, so one that failed leaves a gap instead of moving the rest up. */
export function extractPages(results: SarvamAI.DocAiParseResults): { pages: BookPage[]; rawPageCount: number; failed: number[] } {
  const pages: BookPage[] = [];
  const seen = new Set<number>();
  let before = 0;

  for (const doc of results.documents ?? []) {
    const docPages = [...(doc.pages ?? [])].sort((a, b) => (a.page_num ?? 0) - (b.page_num ?? 0));
    let last = before;
    for (const page of docPages) {
      const number = Math.max(last + 1, before + (page.page_num ?? 0));
      last = number;
      if (page.status && FAILED_PAGE.test(page.status)) continue;
      seen.add(number);
      const layout = buildPageLayout(page.blocks ?? []);
      if (layout.text) {
        pages.push({
          page: number,
          text: layout.text,
          ...(layout.blocks.length > 0 ? { blocks: layout.blocks } : {}),
        });
      }
    }
    before = Math.max(last, before + (doc.page_count ?? 0));
  }
  // A gap counts as lost only when Sarvam says that pages failed. Otherwise the page was blank.
  const missing = Array.from({ length: before }, (_, i) => i + 1).filter((n) => !seen.has(n));
  const lost = results.status === "partially_completed" || (results.usage?.pages_failed ?? 0) > 0;
  return { pages, rawPageCount: before, failed: lost ? missing : [] };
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

  const { pages, rawPageCount, failed } = extractPages(results);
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

  return { status: "done", pages, ...(failed.length > 0 ? { failed } : {}) };
}
