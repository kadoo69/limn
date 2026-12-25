import type { BookPage, PageBlock, TextRange } from "@/lib/types";

/** Layout evidence for one column on a page, read from the PDF text layer. */
export interface ColumnEvidence {
  /** Whether the column's first body line starts indented past the column margin. */
  firstIndented: boolean;
  /** Whether the column's last body line reaches near the column's right edge or ends in a hyphen. */
  lastFull: boolean;
  /** Leading words of the column, used to align with blocks on multi-column pages. */
  firstWords?: string[];
  /** Trailing words of the column, used to align with blocks on multi-column pages. */
  lastWords?: string[];
}

/** Per-page evidence read from a PDF's text layer. */
export interface PageEvidence {
  /** Page number matching BookPage.page. */
  page: number;
  /** Words on the page in reading order, without running heads or page numbers. */
  words: string[];
  /** One entry per detected text column in reading order. */
  columns: ColumnEvidence[];
  /** Word pairs joined by a soft hyphen (\u00AD) in the text layer. */
  softHyphens?: [string, string][];
}

export const PAGE_CHECK_MIN_MATCH = 0.97;
export const PAGE_CHECK_NOTICE = "Some words here may be wrong. See the page.";

export interface PageCheckResult {
  ratio: number;
  matched: number;
  total: number;
  below: boolean;
}

type FlowBlock =
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "text"; text: string }
  | { kind: "note"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "table"; rows: string[][]; headerRow: boolean };

interface DocWords {
  plain: Map<string, number>;
  hyphenated: Map<string, number>;
}

interface EdgeEvidence {
  lastFull: boolean;
  firstIndented: boolean;
}

interface EdgeInfo {
  key: string;
  structural: boolean;
  hasNumber: boolean;
}

const MAX_EDGE_LINE_CHARS = 120;
const SHORT_LINE_CHARS = 80;
const MAX_VERSE_LINE_CHARS = 78;
const MAX_BLOCKS_PER_PAGE = 200;
const MAX_SPARSE_LCS_PAIRS = 500_000;

const WORD_SCAN = /[\p{L}\p{M}]+(?:[-\u2010][\p{L}\p{M}]+)*/gu;
const CHECK_WORD_SCAN = /[\p{L}\p{M}\p{Nd}]+/gu;
const TRAILING_HYPHEN = /([\p{L}\p{M}]+)([-\u2010\u00AD])$/u;
const LEADING_WORD = /^([\p{L}\p{M}]+)/u;
const IN_BLOCK_HYPHEN = /([\p{L}\p{M}]+)([-\u2010\u00AD])[ \t]*\n[ \t]*([\p{L}\p{M}]+)/gu;
const LIST_LEAD = /^\s*(?:[-•*\u2013]\s+|\(?\d{1,3}[.)]\s+)/;
const SENTENCE_END = /[.!?\u0964\u0965\u2026]$/;
const COLON_OR_DASH_END = /(?::\s*[\u2014\u2013-]?|:)$/;
const TRAILING_CLOSERS = /[\s"'\u201D\u2019\u00BB\u203A)\]}\u2070\u00B9\u00B2\u00B3\u2074-\u2079*\u2020\u2021\u00A7]+$/;
const LEADING_OPENERS = /^[\s"'\u201C\u2018\u00AB\u2039(\[\u00BF\u00A1]+/;
const SHORT_ABBREV = /(?:\b(?:Mr|Mrs|Ms|Dr|St|Prof|Rev|Sr|Jr|No|Fig|Eq|e\.g|i\.e|vs)|\b[A-Z])\.$/;
const LOWER_START = /^\p{Ll}/u;
const UPPER_START = /^[\p{Lu}\p{Lt}]/u;

// Strict Roman numerals 2..39 avoid stripping real words like "I", "mid", "dim", or "mix".
const ROMAN_EDGE = "(?:x{1,3}(?:ix|iv|v?i{0,3})|v?i{2,3}|iv|ix|vi)";
const PAGE_WORD = "(?:page|p\\.?|pg\\.?|\\u092A\\u0943\\u0937\\u094D\\u0920|\\u092A\\u0943\\.?|\\u0BAA\\u0B95\\u0BCD\\u0B95\\u0BAE\\u0BCD)";
const PAGE_NUM_TOKEN = `(?:\\p{Nd}+(?:\\s*(?:\\/|of)\\s*\\p{Nd}+)?|${ROMAN_EDGE})`;

const PURE_PAGE_NUM = new RegExp(
  `^[\\s\\u2013\\u2014|\\u2022\\u00B7[\\]()-]*?(?:${PAGE_WORD}\\s*)?(?:\\p{Nd}+(?:\\s*(?:\\/|of)\\s*\\p{Nd}+)?|[ivxlcdm]{2,6}|[ivx])[\\s\\u2013\\u2014|\\u2022\\u00B7[\\]()-]*$`,
  "iu",
);
const LEAD_PAGE_NUM = new RegExp(
  `^[\\s\\u2013\\u2014|\\u2022\\u00B7[\\]()-]*?(?:${PAGE_WORD}\\s*)?${PAGE_NUM_TOKEN}[\\s\\u2013\\u2014|\\u2022\\u00B7[\\]()-]+`,
  "iu",
);
const TRAIL_PAGE_NUM = new RegExp(
  `[\\s\\u2013\\u2014|\\u2022\\u00B7[\\]()-]+(?:${PAGE_WORD}\\s*)?${PAGE_NUM_TOKEN}[\\s\\u2013\\u2014|\\u2022\\u00B7[\\]()-]*$`,
  "iu",
);
const STRUCTURAL_LABEL =
  /^(?:chapter|section|sec\.?|part|unit|lesson|book|act|scene|exercise|question|problem|figure|fig\.?|table|\u0905\u0927\u094D\u092F\u093E\u092F|\u092D\u093E\u0917|\u0916\u0902\u0921|\u0907\u0915\u093E\u0908|\u092A\u093E\u0920|\u092A\u094D\u0930\u0936\u094D\u0928|\u0B85\u0BA4\u0BCD\u0BA4\u0BBF\u0BAF\u0BBE\u0BAF\u0BAE\u0BCD|\u0BAA\u0B95\u0BC1\u0BA4\u0BBF)\s+[\p{Nd}ivxlcdm]+$/iu;
const TRAILING_NOTE_START =
  /^(?:[\u2070\u00B9\u00B2\u00B3\u2074-\u2079]+|[*†‡§]\s|\[\d{1,3}\]\s|(?:fig(?:ure)?|table|plate|chart|diagram|map|\u091A\u093F\u0924\u094D\u0930|\u0924\u093E\u0932\u093F\u0915\u093E)\.?\s*\d)/i;

const DANGLING_END =
  /\b(?:to|of|in|on|at|by|for|with|from|into|onto|upon|over|under|the|a|an|and|or|but|nor|so|yet|that|which|who|whom|whose|as|than|if|when|while|where|is|are|was|were|be|been|being|have|has|had|do|does|did|will|would|shall|should|can|could|may|might|must|not|der|die|das|den|dem|des|ein|eine|einen|einem|einer|und|oder|aber|von|zu|mit|für|auf|aus|bei|nach|vor|über|unter)$/iu;
const TITLE_MINOR = new Set([
  "a", "an", "and", "as", "at", "by", "for", "from", "in", "into", "nor", "of", "on", "or", "the", "to", "with",
]);

const PURE_FOOTNOTE_MARK = /^(?:[\u2070\u00B9\u00B2\u00B3\u2074-\u2079]+|[*†‡§]+|\[\d{1,3}\])$/;
const UNIT_ABBREV = /^(?:cm|mm|km|dm|nm|um|ft|yd|in|mi|sq|ha|mg|kg|ml|cc)$/i;
const SUP_AFTER_WORD = /([\p{L}\p{M}]{2,})([\u2070\u00B9\u00B2\u00B3\u2074-\u2079]+)(?=$|[\s.,;:!?\u0964\u0965"'\u201D\u2019)\]])/gu;
const SUP_AFTER_PUNCT = /([.,;:!?\u0964\u0965"'\u201D\u2019)\]])([\u2070\u00B9\u00B2\u00B3\u2074-\u2079]+)(?=$|[\s.,;:!?\u0964\u0965"'\u201D\u2019)\]])/gu;
const SYMBOL_NOTE_MARK = /([\p{L}\p{M}]{2,}|[.,;:!?\u0964\u0965"'\u201D\u2019)\]])[*†‡§]+(?=$|[\s.,;:!?\u0964\u0965"'\u201D\u2019)\]])/gu;
const BRACKET_NOTE_MARK = /([\p{L}\p{M}]{2,}|[.,;:!?\u0964\u0965"'\u201D\u2019)\]])(?:\[[1-9]\d{0,2}\]|\s+\[[1-9]\d{0,2}\](?=[.,;:!?\u0964\u0965\s]|$))/gu;

const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

const plainKey = (text: string) =>
  text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

/** True when a term is only a footnote mark, such as a superscript number, dagger, or [1]. */
export function isFootnoteMark(term: string): boolean {
  return PURE_FOOTNOTE_MARK.test(term.trim());
}

/** Removes inline footnote marks while leaving math powers like x² and unit exponents like cm² intact. */
export function stripFootnoteMarks(text: string): string {
  return text
    .replace(SUP_AFTER_WORD, (full, word: string) => (UNIT_ABBREV.test(word) ? full : word))
    .replace(SUP_AFTER_PUNCT, "$1")
    .replace(SYMBOL_NOTE_MARK, "$1")
    .replace(BRACKET_NOTE_MARK, "$1");
}

/** True when a line holds only a page number, with optional decoration or "Page" prefix. */
export function isPageNumberLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 40) return false;
  // Single uppercase "I" is an English pronoun; only lowercase Roman "i" counts on its own.
  if (trimmed === "I" || trimmed === "V" || trimmed === "X") return false;
  return PURE_PAGE_NUM.test(trimmed);
}

/** Normalizes a candidate running head or foot line after stripping page numbers from both ends. */
function edgeInfo(line: string): EdgeInfo | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > MAX_EDGE_LINE_CHARS) return null;
  if (isPageNumberLine(trimmed)) return { key: "#", structural: false, hasNumber: true };
  if (STRUCTURAL_LABEL.test(trimmed)) {
    return { key: trimmed.toLowerCase().replace(/\s+/g, " "), structural: true, hasNumber: false };
  }

  let body = trimmed.replace(LEAD_PAGE_NUM, "");
  // Keep numbers that follow a structural label like "Chapter 1", stripping only an outer page number.
  const withoutTrail = body.replace(TRAIL_PAGE_NUM, "");
  if (withoutTrail && !STRUCTURAL_LABEL.test(body)) body = withoutTrail;

  const key = body.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  if (!key) return null;
  return { key, structural: STRUCTURAL_LABEL.test(body), hasNumber: body !== trimmed };
}

/** Bounded Damerau-Levenshtein distance so scans differing by a letter match quickly. */
function boundedEditDistance(a: string, b: string, limit: number): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > limit) return limit + 1;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    let rowMin = limit + 1;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > limit) return limit + 1;
  }
  return dp[m][n];
}

function areNearTwins(a: EdgeInfo, b: EdgeInfo): boolean {
  if (a.key === b.key) return true;
  if (a.key === "#" || b.key === "#") return false;
  if (a.structural || b.structural) return false;
  const minLen = Math.min(a.key.length, b.key.length);
  if (minLen < 4) return false;
  const maxLen = Math.max(a.key.length, b.key.length);
  const limit = maxLen >= 8 ? 2 : 1;
  return boundedEditDistance(a.key, b.key, limit) <= limit;
}

interface EdgeCluster {
  rep: EdgeInfo;
  positions: number[];
  pageIndices: number[];
}

function clusterEdges(indices: number[], infos: (EdgeInfo | null)[]): EdgeCluster[] {
  const clusters: EdgeCluster[] = [];
  for (let pos = 0; pos < indices.length; pos += 1) {
    const idx = indices[pos];
    const info = infos[idx];
    if (!info) continue;
    let target = clusters.find((c) => c.rep.key === info.key);
    if (!target) target = clusters.find((c) => areNearTwins(c.rep, info));
    if (target) {
      target.positions.push(pos);
      target.pageIndices.push(idx);
    } else {
      clusters.push({ rep: info, positions: [pos], pageIndices: [idx] });
    }
  }
  return clusters;
}

function isRunningCluster(cluster: EdgeCluster, subsetSize: number): boolean {
  const count = cluster.pageIndices.length;
  if (count >= 3 && count * 5 >= subsetSize) return true;
  if (count < 3) return false;
  let run = 1;
  for (let i = 1; i < cluster.positions.length; i += 1) {
    if (cluster.positions[i] === cluster.positions[i - 1] + 1) {
      run += 1;
      if (run >= 3) return true;
    } else {
      run = 1;
    }
  }
  return false;
}

/**
 * Flags running heads or footers by comparing left pages, right pages, and all pages.
 * A line counts as a running head when it (or a near twin after stripping edge numbers)
 * stands on at least 3 pages and a fifth of them, or on 3 pages in a row.
 */
export function findRunningEdges(
  lines: (string | null)[],
  pageNumbers: number[],
  isHeading?: boolean[],
): boolean[] {
  const n = lines.length;
  const marked = new Array<boolean>(n).fill(false);
  if (n < 3) return marked;

  const infos = lines.map((line) => (line ? edgeInfo(line) : null));
  const evenIndices: number[] = [];
  const oddIndices: number[] = [];
  const allIndices: number[] = [];
  for (let i = 0; i < n; i += 1) {
    allIndices.push(i);
    if ((pageNumbers[i] ?? i + 1) % 2 === 0) evenIndices.push(i);
    else oddIndices.push(i);
  }

  const markCluster = (cluster: EdgeCluster) => {
    const clusterHasNumber = cluster.pageIndices.some((idx) => infos[idx]?.hasNumber);
    const firstIdx = cluster.pageIndices[0];
    for (const idx of cluster.pageIndices) {
      // Keep an opening book or chapter heading without a page number when the running heads carry numbers.
      if (idx === firstIdx && isHeading?.[idx] && !infos[idx]?.hasNumber && clusterHasNumber) {
        continue;
      }
      marked[idx] = true;
    }
  };

  for (const subset of [evenIndices, oddIndices]) {
    if (subset.length < 3) continue;
    for (const cluster of clusterEdges(subset, infos)) {
      if (isRunningCluster(cluster, subset.length)) markCluster(cluster);
    }
  }

  for (const cluster of clusterEdges(allIndices, infos)) {
    if (!isRunningCluster(cluster, n)) continue;
    const evenIn = cluster.pageIndices.filter((idx) => (pageNumbers[idx] ?? idx + 1) % 2 === 0);
    const oddIn = cluster.pageIndices.filter((idx) => (pageNumbers[idx] ?? idx + 1) % 2 !== 0);
    const clusterHasNumber = cluster.pageIndices.some((idx) => infos[idx]?.hasNumber);
    const firstIdx = cluster.pageIndices[0];
    for (const idx of cluster.pageIndices) {
      const ownParity = (pageNumbers[idx] ?? idx + 1) % 2 === 0 ? evenIn : oddIn;
      const otherParity = (pageNumbers[idx] ?? idx + 1) % 2 === 0 ? oddIn : evenIn;
      // Keep a lone title on page 1 when the repeating running head belongs only to the facing side.
      if (idx === 0 && ownParity.length === 1 && otherParity.length >= 3 && !infos[0]?.hasNumber) {
        continue;
      }
      if (idx === firstIdx && isHeading?.[idx] && !infos[idx]?.hasNumber && clusterHasNumber) {
        continue;
      }
      marked[idx] = true;
    }
  }

  return marked;
}

function extractBlocks(page: BookPage): FlowBlock[] {
  if (page.blocks && page.blocks.length > 0) {
    const out: FlowBlock[] = [];
    for (const block of page.blocks) {
      if (block.kind === "heading") {
        const text = page.text.slice(block.range[0], block.range[1]).trim();
        // A numbered line that is a whole long sentence is a footnote that was read as a heading.
        const footnote = /^\d{1,2}[.)]?\s/.test(text) && /[.!?।]$/.test(text) && countWords(text) >= 8;
        if (text) out.push(footnote ? { kind: "note", text } : { kind: "heading", level: block.level, text });
      } else if (block.kind === "text") {
        const text = page.text.slice(block.range[0], block.range[1]).trim();
        if (text) out.push({ kind: "text", text });
      } else if (block.kind === "note") {
        const text = page.text.slice(block.range[0], block.range[1]).trim();
        if (text) out.push({ kind: "note", text });
      } else if (block.kind === "list") {
        const items = block.items.map(([s, e]) => page.text.slice(s, e).trim()).filter(Boolean);
        if (items.length > 0) out.push({ kind: "list", items });
      } else if (block.kind === "table") {
        const rows = block.rows.map((row) => row.map(([s, e]) => page.text.slice(s, e).trim()));
        if (rows.length > 0) out.push({ kind: "table", rows, headerRow: block.headerRow });
      }
    }
    return out;
  }

  return page.text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((text): FlowBlock => ({ kind: "text", text }));
}

function edgeBlockIndex(blocks: FlowBlock[], side: "head" | "foot"): number {
  if (blocks.length === 0) return -1;
  if (side === "head") return 0;
  // Skip footnotes moved to the foot of the page so a footer sitting above them is still seen.
  let idx = blocks.length - 1;
  while (idx > 0 && blocks[idx].kind === "note") idx -= 1;
  return blocks[idx].kind === "note" ? -1 : idx;
}

function edgeLineOf(blocks: FlowBlock[], side: "head" | "foot"): { line: string; heading: boolean } | null {
  const idx = edgeBlockIndex(blocks, side);
  if (idx < 0) return null;
  const block = blocks[idx];
  if (!block || (block.kind !== "text" && block.kind !== "heading")) return null;
  const text = block.text.trim();
  if (!text) return null;
  const nl = side === "head" ? text.indexOf("\n") : text.lastIndexOf("\n");
  const line = nl < 0 ? text : (side === "head" ? text.slice(0, nl) : text.slice(nl + 1)).trim();
  return line ? { line, heading: block.kind === "heading" && nl < 0 } : null;
}

function removeEdgeLine(blocks: FlowBlock[], side: "head" | "foot"): void {
  const idx = edgeBlockIndex(blocks, side);
  if (idx < 0) return;
  const block = blocks[idx];
  if (!block || (block.kind !== "text" && block.kind !== "heading")) return;
  const text = block.text.trim();
  const nl = side === "head" ? text.indexOf("\n") : text.lastIndexOf("\n");
  if (nl < 0) {
    blocks.splice(idx, 1);
    return;
  }
  const rest = (side === "head" ? text.slice(nl + 1) : text.slice(0, nl)).trim();
  if (rest) block.text = rest;
  else blocks.splice(idx, 1);
}

/** Strips lines that repeat at the head or foot according to the running-head rules. */
function stripRunningEdges(pages: { page: number; blocks: FlowBlock[] }[]): void {
  if (pages.length < 3) return;
  const pageNumbers = pages.map((p) => p.page);

  for (const side of ["head", "foot"] as const) {
    // Up to two passes catch a page number and running head sitting on adjacent lines.
    for (let pass = 0; pass < 2; pass += 1) {
      const edges = pages.map(({ blocks }) => edgeLineOf(blocks, side));
      const lines = edges.map((e) => e?.line ?? null);
      const headings = edges.map((e) => Boolean(e?.heading));
      const flagged = findRunningEdges(lines, pageNumbers, headings);
      let removed = false;
      for (let i = 0; i < pages.length; i += 1) {
        if (flagged[i]) {
          removeEdgeLine(pages[i].blocks, side);
          removed = true;
        }
      }
      if (!removed) break;
    }
  }
}

function collectDocWords(pages: { blocks: FlowBlock[] }[]): DocWords {
  const plain = new Map<string, number>();
  const hyphenated = new Map<string, number>();
  const scan = (text: string) => {
    const words = text.toLowerCase().match(WORD_SCAN);
    if (!words) return;
    for (let i = 0; i < words.length; i += 1) {
      const word = words[i].replace(/\u2010/g, "-");
      if (word.includes("-")) hyphenated.set(word, (hyphenated.get(word) ?? 0) + 1);
      else plain.set(word, (plain.get(word) ?? 0) + 1);
    }
  };
  for (const page of pages) {
    for (const block of page.blocks) {
      if (block.kind === "heading" || block.kind === "text" || block.kind === "note") scan(block.text);
      else if (block.kind === "list") block.items.forEach(scan);
      else block.rows.forEach((row) => row.forEach(scan));
    }
  }
  return { plain, hyphenated };
}

function endsWithBreakHyphen(text: string): boolean {
  const trimmed = text.trimEnd();
  return !trimmed.endsWith("--") && TRAILING_HYPHEN.test(trimmed);
}

function endsSentence(text: string): boolean {
  const trimmed = text.trimEnd();
  if (!trimmed) return true;
  if (COLON_OR_DASH_END.test(trimmed)) return true;
  const core = trimmed.replace(TRAILING_CLOSERS, "");
  if (!core) return true;
  if (SHORT_ABBREV.test(core)) return false;
  return SENTENCE_END.test(core);
}

function startsLower(text: string): boolean {
  return LOWER_START.test(text.replace(LEADING_OPENERS, ""));
}

function startsUpper(text: string): boolean {
  return UPPER_START.test(text.replace(LEADING_OPENERS, ""));
}

/** True when a multi-line block is laid out as verse rather than prose wrapped at a margin. */
function isVerseBlock(text: string): boolean {
  if (!text.includes("\n")) return false;
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return false;
  const maxLen = Math.max(...lines.map((l) => l.length));
  if (maxLen > MAX_VERSE_LINE_CHARS) return false;

  let capAfterOpen = 0;
  for (let i = 1; i < lines.length; i += 1) {
    if (!endsSentence(lines[i - 1]) && !endsWithBreakHyphen(lines[i - 1]) && startsUpper(lines[i])) {
      capAfterOpen += 1;
    }
  }
  if (capAfterOpen >= 2 || (lines.length === 2 && capAfterOpen === 1 && maxLen <= 60)) return true;

  const body = lines.slice(0, -1);
  const avgBody = body.reduce((sum, l) => sum + l.length, 0) / body.length;
  const maxBody = Math.max(...body.map((l) => l.length));
  if (lines.length >= 3 && maxBody <= 52 && avgBody <= 45) return true;
  if (lines.length === 2 && maxLen <= 42 && avgBody <= 36 && !endsWithBreakHyphen(lines[0])) return true;
  return false;
}

function isShortStandaloneLine(text: string): boolean {
  if (text.includes("\n")) return false;
  const trimmed = text.trim();
  if (trimmed.length > SHORT_LINE_CHARS || countWords(trimmed) > 12) return false;
  if (/[,;:\-\u2010\u00AD\u2014]$/.test(trimmed)) return false;
  return true;
}

/** True when a short standalone line looks like an untagged heading or byline rather than prose. */
function isLikelyHeadingOrByline(text: string, afterHeaderOrStart: boolean): boolean {
  if (text.includes("\n")) return false;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 60) return false;
  if (/[,;:\-\u2010\u00AD\u2014]$/.test(trimmed)) return false;
  if (DANGLING_END.test(trimmed)) return false;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 8) return false;
  // ALL CAPS label such as "PREFACE". Hindi and Tamil have no capitals, so a capital must be there.
  if (/\p{Lu}/u.test(trimmed) && !/\p{Ll}/u.test(trimmed)) return true;
  // Explicit byline such as "By Henry David Thoreau".
  if (/^by\s+\p{Lu}/u.test(trimmed)) return true;
  // Title Case line such as "Where I Lived" or "Two Columns".
  const major = words.filter((w, i) => i === 0 || !TITLE_MINOR.has(w.toLowerCase()));
  if (words.length <= 6 && major.length > 0 && major.every((w) => UPPER_START.test(w))) return true;
  return afterHeaderOrStart && words.length <= 2;
}

function isTrailingNote(block: FlowBlock): boolean {
  if (block.kind === "note") return true;
  return block.kind === "text" && TRAILING_NOTE_START.test(block.text.trimStart());
}

/**
 * Decides whether a hyphen at a line, column, or page break belongs to the word itself.
 * Order of proof: joined word in doc, hyphenated word in doc, soft hyphen, both halves elsewhere, else join.
 */
function keepHyphen(
  left: string,
  right: string,
  hyphenChar: string,
  words: DocWords,
  softHyphens: ReadonlySet<string>,
): boolean {
  const l = left.toLowerCase();
  const r = right.toLowerCase();

  if ((words.plain.get(l + r) ?? 0) > 0) return false;
  if ((words.hyphenated.get(`${l}-${r}`) ?? 0) > 0) return true;
  if (hyphenChar === "\u00AD" || softHyphens.has(`${l}\0${r}`)) return false;

  // Subtract the split halves themselves from words.plain so only occurrences elsewhere count.
  const minCount = l === r ? 2 : 1;
  const leftElsewhere = l.length >= 2 && (words.plain.get(l) ?? 0) > minCount;
  const rightElsewhere = r.length >= 2 && (words.plain.get(r) ?? 0) > minCount;
  if (leftElsewhere && rightElsewhere) return true;

  return false;
}

function resolveInlineHyphens(
  text: string,
  getWords: () => DocWords,
  softHyphens: ReadonlySet<string>,
): string {
  if (!text.includes("\n") || isVerseBlock(text)) return text;
  if (!/[-\u2010\u00AD][ \t]*\n/.test(text)) return text;
  return text.replace(IN_BLOCK_HYPHEN, (_full, left: string, hyphen: string, right: string) =>
    keepHyphen(left, right, hyphen, getWords(), softHyphens) ? `${left}-${right}` : `${left}${right}`,
  );
}

function joinBlockText(
  prev: string,
  next: string,
  getWords: () => DocWords,
  softHyphens: ReadonlySet<string>,
): string {
  const a = prev.trimEnd();
  const b = next.trimStart();
  const hm = !a.endsWith("--") ? TRAILING_HYPHEN.exec(a) : null;
  const wm = hm ? LEADING_WORD.exec(b) : null;
  if (hm && wm) {
    const keep = keepHyphen(hm[1], wm[1], hm[2], getWords(), softHyphens);
    return keep ? `${a.slice(0, -1)}-${b}` : `${a.slice(0, -1)}${b}`;
  }
  return `${a} ${b}`;
}

interface JoinContext {
  samePage: boolean;
  inShortRun: boolean;
  afterHeaderOrStart: boolean;
  edge?: EdgeEvidence;
}

function shouldJoin(prev: FlowBlock, next: FlowBlock, ctx: JoinContext): boolean {
  if (prev.kind !== "text" || next.kind !== "text") return false;
  const a = prev.text.trim();
  const b = next.text.trim();
  if (!a || !b) return false;
  if (LIST_LEAD.test(b)) return false;
  if (isTrailingNote(prev) || isTrailingNote(next)) return false;
  if (isVerseBlock(a) || isVerseBlock(b)) return false;

  const hasHyphen = endsWithBreakHyphen(a);
  const nextLower = startsLower(b);
  if (STRUCTURAL_LABEL.test(a) && !nextLower) return false;

  if (ctx.edge) {
    if (ctx.edge.firstIndented) return false;
    if (ctx.edge.lastFull || hasHyphen) return true;
    if (endsSentence(a)) return false;
    if (nextLower) return true;
    return !ctx.samePage && !isLikelyHeadingOrByline(a, ctx.afterHeaderOrStart);
  }

  if (endsSentence(a)) return false;
  const nextUpper = startsUpper(b);

  if (ctx.samePage) {
    if (ctx.inShortRun && !hasHyphen) return false;
    // Two short blocks on one page are verse lines or front matter unless hyphenated or lowercase-continued.
    if (a.length <= SHORT_LINE_CHARS && b.length <= SHORT_LINE_CHARS && !hasHyphen && !nextLower) {
      return false;
    }
    if (isShortStandaloneLine(a) && (nextUpper || (ctx.afterHeaderOrStart && !nextLower))) {
      return false;
    }
    if (isShortStandaloneLine(a) && !nextLower && !hasHyphen) return false;
    return true;
  }

  // Across a page end without layout positions: a capital at the top is not proof of a new paragraph.
  if (!nextLower && !hasHyphen && isLikelyHeadingOrByline(a, ctx.afterHeaderOrStart)) {
    return false;
  }
  return true;
}

function shortRunFlags(blocks: FlowBlock[]): boolean[] {
  const short = blocks.map(
    (b) => b.kind === "text" && !b.text.includes("\n") && b.text.trim().length <= 75 && !endsWithBreakHyphen(b.text),
  );
  const flags = new Array<boolean>(blocks.length).fill(false);
  let i = 0;
  while (i < short.length) {
    if (!short[i]) {
      i += 1;
      continue;
    }
    let j = i + 1;
    while (j < short.length && short[j]) j += 1;
    if (j - i >= 3) {
      for (let k = i; k < j; k += 1) flags[k] = true;
    }
    i = j;
  }
  return flags;
}

const LIGATURES: Record<string, string> = {
  "\uFB00": "ff",
  "\uFB01": "fi",
  "\uFB02": "fl",
  "\uFB03": "ffi",
  "\uFB04": "ffl",
  "\uFB05": "st",
  "\uFB06": "st",
};
const LIGATURE_RE = /[\uFB00-\uFB06]/g;

function checkWordsOf(text: string): string[] {
  return (
    text
      .replace(/\u00AD/g, "")
      .replace(LIGATURE_RE, (ch) => LIGATURES[ch] ?? ch)
      .normalize("NFC")
      .toLowerCase()
      .match(CHECK_WORD_SCAN) ?? []
  );
}

function edgeWordsMatch(blockWords: string[], targetWords: string[], side: "head" | "tail"): boolean {
  const target = targetWords.flatMap((w) => checkWordsOf(w));
  if (target.length === 0 || blockWords.length === 0) return false;
  const take = Math.min(target.length, blockWords.length, 4);
  const slice = side === "head" ? blockWords.slice(0, take) : blockWords.slice(-take);
  const want = side === "head" ? target.slice(0, take) : target.slice(-take);
  let hits = 0;
  for (let i = 0; i < take; i += 1) {
    if (slice[i] === want[i]) hits += 1;
  }
  return take === 1 ? hits === 1 : hits >= Math.ceil(take * 0.6);
}

function findColumnEdge(
  prevText: string,
  nextText: string,
  columns: ColumnEvidence[] | undefined,
  textBlockIndex: number,
  totalTextBlocks: number,
): EdgeEvidence | undefined {
  if (!columns || columns.length < 2) return undefined;
  const prevWords = checkWordsOf(prevText);
  const nextWords = checkWordsOf(nextText);
  for (let c = 0; c < columns.length - 1; c += 1) {
    const colA = columns[c];
    const colB = columns[c + 1];
    if (colA.lastWords?.length && colB.firstWords?.length) {
      if (edgeWordsMatch(prevWords, colA.lastWords, "tail") && edgeWordsMatch(nextWords, colB.firstWords, "head")) {
        return { lastFull: colA.lastFull, firstIndented: colB.firstIndented };
      }
    } else if (!colA.lastWords && !colB.firstWords && columns.length === 2 && totalTextBlocks === 2 && textBlockIndex === 1) {
      return { lastFull: colA.lastFull, firstIndented: colB.firstIndented };
    }
  }
  return undefined;
}

function joinWithinPage(
  blocks: FlowBlock[],
  getWords: () => DocWords,
  softHyphens: ReadonlySet<string>,
  columns?: ColumnEvidence[],
): FlowBlock[] {
  const cleaned = blocks.map((b) =>
    b.kind === "text" ? { kind: "text" as const, text: resolveInlineHyphens(b.text, getWords, softHyphens) } : b,
  );
  const shortRuns = shortRunFlags(cleaned);
  const totalTextBlocks = cleaned.filter((b) => b.kind === "text").length;
  let seenTextBlocks = 0;
  const merged: FlowBlock[] = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const block = cleaned[i];
    const textIdx = block.kind === "text" ? seenTextBlocks : -1;
    if (block.kind === "text") seenTextBlocks += 1;
    const prev = merged[merged.length - 1];
    const beforePrev = merged[merged.length - 2];
    const afterHeaderOrStart = merged.length === 1 || beforePrev?.kind === "heading";
    const edge =
      prev?.kind === "text" && block.kind === "text"
        ? findColumnEdge(prev.text, block.text, columns, textIdx, totalTextBlocks)
        : undefined;
    if (
      prev &&
      shouldJoin(prev, block, {
        samePage: true,
        inShortRun: shortRuns[i - 1] || shortRuns[i],
        afterHeaderOrStart,
        edge,
      })
    ) {
      merged[merged.length - 1] = {
        kind: "text",
        text: joinBlockText(
          (prev as { kind: "text"; text: string }).text,
          (block as { kind: "text"; text: string }).text,
          getWords,
          softHyphens,
        ),
      };
    } else {
      merged.push(block);
    }
  }
  return merged;
}

function serializePage(pageNum: number, flowBlocks: FlowBlock[], warning?: string): BookPage {
  const chunks: string[] = [];
  const blocks: PageBlock[] = [];
  let cursor = 0;

  const sep = () => {
    if (chunks.length > 0) {
      chunks.push("\n\n");
      cursor += 2;
    }
  };

  for (const block of flowBlocks) {
    if (block.kind === "heading") {
      const text = block.text.trim();
      if (!text) continue;
      sep();
      const start = cursor;
      chunks.push(text);
      cursor += text.length;
      blocks.push({ kind: "heading", range: [start, cursor], level: block.level });
    } else if (block.kind === "text" || block.kind === "note") {
      const text = block.text.trim();
      if (!text) continue;
      sep();
      const start = cursor;
      chunks.push(text);
      cursor += text.length;
      blocks.push({ kind: block.kind, range: [start, cursor] });
    } else if (block.kind === "list") {
      const items = block.items.map((item) => item.trim()).filter(Boolean);
      if (items.length === 0) continue;
      sep();
      const blockStart = cursor;
      const ranges: TextRange[] = [];
      for (let i = 0; i < items.length; i += 1) {
        if (i > 0) {
          chunks.push("\n");
          cursor += 1;
        }
        const s = cursor;
        chunks.push(items[i]);
        cursor += items[i].length;
        ranges.push([s, cursor]);
      }
      blocks.push({ kind: "list", range: [blockStart, cursor], items: ranges });
    } else if (block.kind === "table") {
      if (block.rows.length === 0) continue;
      sep();
      const blockStart = cursor;
      const rowRanges: TextRange[][] = [];
      for (let r = 0; r < block.rows.length; r += 1) {
        if (r > 0) {
          chunks.push("\n");
          cursor += 1;
        }
        const cells = block.rows[r];
        const cellRanges: TextRange[] = [];
        for (let c = 0; c < cells.length; c += 1) {
          if (c > 0) {
            chunks.push("\t");
            cursor += 1;
          }
          const s = cursor;
          chunks.push(cells[c]);
          cursor += cells[c].length;
          cellRanges.push([s, cursor]);
        }
        rowRanges.push(cellRanges);
      }
      blocks.push({ kind: "table", range: [blockStart, cursor], rows: rowRanges, headerRow: block.headerRow });
    }
  }

  const text = chunks.join("");
  return {
    page: pageNum,
    text,
    ...(blocks.length > 0 && blocks.length <= MAX_BLOCKS_PER_PAGE ? { blocks } : {}),
    ...(warning ? { warning } : {}),
  };
}

function toEvidenceMap(
  evidence?: readonly PageEvidence[] | ReadonlyMap<number, PageEvidence>,
): { byPage: Map<number, PageEvidence>; softHyphens: Set<string> } {
  const byPage = new Map<number, PageEvidence>();
  const softHyphens = new Set<string>();
  if (!evidence) return { byPage, softHyphens };
  const list = evidence instanceof Map ? [...evidence.values()] : evidence;
  for (const ev of list) {
    byPage.set(ev.page, ev);
    for (const [l, r] of ev.softHyphens ?? []) {
      softHyphens.add(`${l.toLowerCase()}\0${r.toLowerCase()}`);
    }
  }
  return { byPage, softHyphens };
}

/**
 * Strips repeating running heads/footers and rejoins paragraphs broken across column or page ends.
 * Uses PDF text-layer layout evidence when provided and falls back to punctuation and casing otherwise.
 */
export function joinPages(
  pages: BookPage[],
  evidence?: readonly PageEvidence[] | ReadonlyMap<number, PageEvidence>,
): BookPage[] {
  if (pages.length === 0) return [];
  const { byPage, softHyphens } = toEvidenceMap(evidence);
  const working = pages.map((page) => ({
    page: page.page,
    blocks: extractBlocks(page),
    warning: page.warning,
  }));
  stripRunningEdges(working);
  let cachedWords: DocWords | null = null;
  const getWords = () => (cachedWords ??= collectDocWords(working));

  const out: { page: number; lastSourcePage: number; blocks: FlowBlock[]; warning?: string }[] = [];
  for (const current of working) {
    const currEv = byPage.get(current.page);
    const blocks = joinWithinPage(current.blocks, getWords, softHyphens, currEv?.columns);
    if (blocks.length === 0) continue;

    if (out.length > 0) {
      // Peek past any footnote or caption sitting at the bottom of preceding pages.
      let targetPageIdx = out.length - 1;
      let bodyIdx = -1;
      while (targetPageIdx >= 0) {
        const candidate = out[targetPageIdx];
        let idx = candidate.blocks.length - 1;
        while (idx > 0 && isTrailingNote(candidate.blocks[idx])) idx -= 1;
        if (!isTrailingNote(candidate.blocks[idx])) {
          bodyIdx = idx;
          break;
        }
        targetPageIdx -= 1;
      }
      if (bodyIdx >= 0) {
        const prevPage = out[targetPageIdx];
        const prevBlock = prevPage.blocks[bodyIdx];
        const beforePrev = bodyIdx > 0 ? prevPage.blocks[bodyIdx - 1] : undefined;
        const afterHeaderOrStart = bodyIdx === 0 || beforePrev?.kind === "heading";
        const prevEv = byPage.get(prevPage.lastSourcePage);
        const prevCol = prevEv?.columns[prevEv.columns.length - 1];
        const nextCol = currEv?.columns[0];
        let edge: EdgeEvidence | undefined;
        if (prevCol && nextCol && prevBlock?.kind === "text" && blocks[0]?.kind === "text") {
          const nextAligned =
            !nextCol.firstWords?.length || edgeWordsMatch(checkWordsOf(blocks[0].text), nextCol.firstWords, "head");
          const hasTrailingNote = bodyIdx < prevPage.blocks.length - 1;
          const prevAligned =
            !prevCol.lastWords?.length || edgeWordsMatch(checkWordsOf(prevBlock.text), prevCol.lastWords, "tail");
          if (nextAligned && (prevAligned || !hasTrailingNote)) {
            edge = { lastFull: prevCol.lastFull, firstIndented: nextCol.firstIndented };
          } else if (nextAligned && nextCol.firstIndented) {
            edge = { lastFull: false, firstIndented: true };
          }
        }
        if (
          prevBlock &&
          shouldJoin(prevBlock, blocks[0], {
            samePage: false,
            inShortRun: false,
            afterHeaderOrStart,
            edge,
          })
        ) {
          prevPage.blocks[bodyIdx] = {
            kind: "text",
            text: joinBlockText(
              (prevBlock as { kind: "text"; text: string }).text,
              (blocks[0] as { kind: "text"; text: string }).text,
              getWords,
              softHyphens,
            ),
          };
          blocks.shift();
          if (blocks.every(isTrailingNote)) {
            prevPage.lastSourcePage = current.page;
          }
          if (blocks.length === 0 && current.warning && !prevPage.warning) {
            prevPage.warning = current.warning;
          }
        }
      }
    }

    if (blocks.length > 0) {
      out.push({ page: current.page, lastSourcePage: current.page, blocks, warning: current.warning });
    }
  }

  return out
    .map(({ page, blocks, warning }) => serializePage(page, blocks, warning))
    .filter((page) => page.text.length > 0);
}

/** Exact LCS length via Hunt-Szymanski patience sort, with two-row DP fallback for repetitive inputs. */
function lcsLength(a: readonly string[], b: readonly string[]): number {
  let lo = 0;
  let hiA = a.length;
  let hiB = b.length;
  while (lo < hiA && lo < hiB && a[lo] === b[lo]) lo += 1;
  while (hiA > lo && hiB > lo && a[hiA - 1] === b[hiB - 1]) {
    hiA -= 1;
    hiB -= 1;
  }
  const fixed = lo + (a.length - hiA);
  const m = hiA - lo;
  const n = hiB - lo;
  if (m === 0 || n === 0) return fixed;

  const needed = new Set<string>();
  for (let i = lo; i < hiA; i += 1) needed.add(a[i]);

  const positions = new Map<string, number[]>();
  for (let j = hiB - 1; j >= lo; j -= 1) {
    const word = b[j];
    if (!needed.has(word)) continue;
    const list = positions.get(word);
    if (list) list.push(j - lo);
    else positions.set(word, [j - lo]);
  }

  let pairs = 0;
  for (let i = lo; i < hiA; i += 1) {
    pairs += positions.get(a[i])?.length ?? 0;
  }
  if (pairs === 0) return fixed;

  if (pairs <= MAX_SPARSE_LCS_PAIRS) {
    const tails: number[] = [];
    for (let i = lo; i < hiA; i += 1) {
      const list = positions.get(a[i]);
      if (!list) continue;
      for (let k = 0; k < list.length; k += 1) {
        const idx = list[k];
        let left = 0;
        let right = tails.length;
        while (left < right) {
          const mid = (left + right) >>> 1;
          if (tails[mid] < idx) left = mid + 1;
          else right = mid;
        }
        if (left === tails.length) tails.push(idx);
        else tails[left] = idx;
      }
    }
    return fixed + tails.length;
  }

  let prev = new Uint32Array(n + 1);
  let curr = new Uint32Array(n + 1);
  for (let i = 1; i <= m; i += 1) {
    const aw = a[lo + i - 1];
    curr[0] = 0;
    for (let j = 1; j <= n; j += 1) {
      curr[j] = aw === b[lo + j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], curr[j - 1]);
    }
    const swap = prev;
    prev = curr;
    curr = swap;
  }
  return fixed + prev[n];
}

function normalizeLayerWords(layerWords: readonly string[]): string[] {
  const merged: string[] = [];
  for (let i = 0; i < layerWords.length; i += 1) {
    const raw = layerWords[i];
    if (!raw) continue;
    if (i + 1 < layerWords.length && endsWithBreakHyphen(raw) && LEADING_WORD.test(layerWords[i + 1])) {
      merged.push(raw.trimEnd().slice(0, -1) + layerWords[i + 1].trimStart());
      i += 1;
    } else {
      merged.push(raw);
    }
  }
  return merged.flatMap((w) => checkWordsOf(w));
}

/**
 * Counts how many words from a page's text layer (without running heads) appear in our text in order.
 * Pages below 97% are retried once by themselves before warning the reader.
 */
export function checkPageWords(layerWords: readonly string[], ourText: string): PageCheckResult {
  const expected = normalizeLayerWords(layerWords);
  if (expected.length === 0) return { ratio: 1, matched: 0, total: 0, below: false };
  const actual = checkWordsOf(ourText.replace(IN_BLOCK_HYPHEN, "$1$3"));
  const matched = lcsLength(expected, actual);
  const ratio = matched / expected.length;
  return { ratio, matched, total: expected.length, below: ratio < PAGE_CHECK_MIN_MATCH };
}

const MAX_FRONT_LINES = 3;

function isRealParagraph(block: PageBlock, text: string): boolean {
  if (block.kind !== "text") return false;
  const trimmed = text.trim();
  const words = countWords(trimmed);
  if (words >= 18 || trimmed.length >= 110) return true;
  if (words >= 3 && SENTENCE_END.test(trimmed.replace(TRAILING_CLOSERS, ""))) return true;
  return false;
}

function isFrontShortLine(block: PageBlock, text: string): boolean {
  if (block.kind !== "text") return false;
  const trimmed = text.trim();
  if (!trimmed || trimmed.includes("\n")) return false;
  if (trimmed.length > 100 || countWords(trimmed) > 15) return false;
  if (SENTENCE_END.test(trimmed.replace(TRAILING_CLOSERS, ""))) return false;
  return true;
}

/**
 * Finds short front lines (such as a subtitle or byline) standing between the title and the first
 * real paragraph on page 1. Returns block indices belonging to the front and any subtitle text.
 */
export function frontMatterOf(
  page: BookPage | undefined,
  bookTitle: string,
): { frontIndices: Set<number>; subtitle: string } {
  const empty = { frontIndices: new Set<number>(), subtitle: "" };
  if (!page || !page.text.trim()) return empty;
  const blocks: PageBlock[] =
    page.blocks && page.blocks.length > 0
      ? page.blocks
      : [...page.text.matchAll(/\S[\s\S]*?(?=\n\s*\n|$(?![\s\S]))/g)].map(
          (m): PageBlock => ({
            kind: "text",
            range: [m.index, m.index + m[0].length],
          }),
        );
  if (blocks.length < 2) return empty;

  const textOf = (b: PageBlock) => page.text.slice(b.range[0], b.range[1]).trim();
  const titleNorm = plainKey(bookTitle);
  const firstText = textOf(blocks[0]);
  const firstIsTitle =
    (titleNorm.length > 0 && plainKey(firstText) === titleNorm) ||
    (blocks[0].kind === "heading" && blocks[0].level === 1);
  if (!firstIsTitle) return empty;

  const frontIndices = new Set<number>([0]);
  let subtitle = "";
  if (blocks[0].kind === "heading" && blocks[0].level === 1 && plainKey(firstText) !== titleNorm && !STRUCTURAL_LABEL.test(firstText)) {
    subtitle = firstText.slice(0, 160);
  }

  let foundProse = false;
  for (let i = 1; i < blocks.length && i <= MAX_FRONT_LINES + 1; i += 1) {
    const block = blocks[i];
    const text = textOf(block);
    if (isRealParagraph(block, text)) {
      foundProse = true;
      break;
    }
    if (block.kind === "list" || block.kind === "table" || block.kind === "note") break;
    if (block.kind === "heading") {
      if (block.level === 3 || (titleNorm.length > 0 && plainKey(text) === titleNorm)) {
        frontIndices.add(i);
        if (!subtitle && plainKey(text) !== titleNorm && !STRUCTURAL_LABEL.test(text)) subtitle = text.slice(0, 160);
        continue;
      }
      break;
    }
    if (isFrontShortLine(block, text)) {
      frontIndices.add(i);
      if (!subtitle && plainKey(text) !== titleNorm && !isPageNumberLine(text) && !STRUCTURAL_LABEL.test(text)) {
        subtitle = text.slice(0, 160);
      }
      continue;
    }
    break;
  }

  if (!foundProse) return empty;
  return { frontIndices, subtitle };
}
