import { findRunningEdges, isPageNumberLine, type ColumnEvidence, type PageEvidence } from "@/lib/flow";
import { authorFromLine, isJunkTitle } from "./guess";

/** One positioned text piece from a PDF page, in top-down viewport coordinates. */
export interface RawPdfItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hasEOL?: boolean;
}

export interface RawPdfPage {
  page: number;
  width: number;
  height: number;
  items: RawPdfItem[];
}

interface VisualLine {
  x0: number;
  x1: number;
  y: number;
  height: number;
  text: string;
  firstWordWidth: number;
}

interface BuiltPage {
  page: number;
  width: number;
  bodyHeight: number;
  topSpan: VisualLine[];
  columns: VisualLine[][];
  bottomSpan: VisualLine[];
}

const TRAILING_HYPHEN = /([\p{L}\p{M}]+)([-\u2010\u00AD])$/u;
const TRAILING_SOFT_HYPHEN = /([\p{L}\p{M}]+)\u00AD$/u;
const LEADING_WORD = /^([\p{L}\p{M}]+)/u;
const INLINE_SOFT_HYPHEN = /([\p{L}\p{M}]+)\u00AD([\p{L}\p{M}]+)/gu;
const WORD_TOKEN = /[\p{L}\p{M}\p{Nd}]+(?:-[\p{L}\p{M}\p{Nd}]+)*/gu;
const SENTENCE_END = /[.!?\u0964\u0965]["'\u201D\u2019)\]]*$/;
const FOOTNOTE_LINE_LEAD = /^(?:[\u2070\u00B9\u00B2\u00B3\u2074-\u2079]+|[*†‡§]\s|\[\d{1,3}\]\s)/;

/** Turns pdfjs TextContent items and viewport.transform into top-down RawPdfItems. */
export function itemsFromPdfContent(items: readonly unknown[], viewportTransform: readonly number[]): RawPdfItem[] {
  const [va = 1, vb = 0, vc = 0, vd = -1, ve = 0, vf = 0] = viewportTransform;
  const out: RawPdfItem[] = [];
  for (const raw of items) {
    if (typeof raw !== "object" || raw === null || !("str" in raw)) continue;
    const item = raw as { str?: unknown; transform?: unknown; width?: unknown; height?: unknown; hasEOL?: unknown };
    if (typeof item.str !== "string" || !Array.isArray(item.transform) || item.transform.length < 6) continue;
    const [ia, ib, ic, id, ie, ifVal] = item.transform as number[];
    const w = typeof item.width === "number" && Number.isFinite(item.width) ? item.width : 0;
    const rawH = typeof item.height === "number" && item.height > 0 ? item.height : Math.hypot(ic, id);
    const axisLen = Math.hypot(ia, ib);
    const dx = axisLen > 0 ? (ia / axisLen) * w : w;
    const dy = axisLen > 0 ? (ib / axisLen) * w : 0;

    const x1 = va * ie + vc * ifVal + ve;
    const y1 = vb * ie + vd * ifVal + vf;
    const x2 = va * (ie + dx) + vc * (ifVal + dy) + ve;
    const y2 = vb * (ie + dx) + vd * (ifVal + dy) + vf;

    out.push({
      str: item.str,
      x: Math.min(x1, x2),
      y: (y1 + y2) / 2,
      width: Math.abs(x2 - x1),
      height: rawH > 0 ? rawH : 10,
      hasEOL: item.hasEOL === true,
    });
  }
  return out;
}

function median(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function percentile(values: number[], p: number, fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

function joinLineItems(items: RawPdfItem[], bodyHeight: number): VisualLine {
  const ordered = [...items].sort((a, b) => a.x - b.x);
  const parts: string[] = [];
  let prevEnd = ordered[0].x;
  let prevHadSpace = false;
  let x0 = Infinity;
  let x1 = -Infinity;
  let ySum = 0;
  let maxH = 0;
  let firstWordEnd = -1;
  let startedWord = false;
  let finishedFirstWord = false;

  for (let i = 0; i < ordered.length; i += 1) {
    const it = ordered[i];
    const trimmed = it.str.trim();
    if (!trimmed) {
      if (parts.length > 0) prevHadSpace = true;
      continue;
    }
    const right = it.x + Math.max(0, it.width);
    if (it.x < x0) x0 = it.x;
    if (right > x1) x1 = right;
    ySum += it.y;
    if (it.height > maxH) maxH = it.height;

    const gap = it.x - prevEnd;
    const needSpace =
      parts.length > 0 &&
      (prevHadSpace || /^\s/.test(it.str) || gap > Math.max(0.5, bodyHeight * 0.12));
    if (needSpace) parts.push(" ");
    parts.push(trimmed);

    if (!startedWord) {
      startedWord = true;
      const spaceAt = trimmed.indexOf(" ");
      if (spaceAt >= 0) {
        const share = spaceAt / Math.max(1, trimmed.length);
        firstWordEnd = it.x + Math.max(0, it.width) * share;
        finishedFirstWord = true;
      } else {
        firstWordEnd = right;
        if (/\s$/.test(it.str)) finishedFirstWord = true;
      }
    } else if (!finishedFirstWord) {
      if (needSpace) {
        finishedFirstWord = true;
      } else {
        const spaceAt = trimmed.indexOf(" ");
        if (spaceAt >= 0) {
          const share = spaceAt / Math.max(1, trimmed.length);
          firstWordEnd = it.x + Math.max(0, it.width) * share;
          finishedFirstWord = true;
        } else {
          firstWordEnd = right;
          if (/\s$/.test(it.str)) finishedFirstWord = true;
        }
      }
    }

    prevEnd = right;
    prevHadSpace = /\s$/.test(it.str);
  }

  const nonEmptyCount = ordered.filter((it) => it.str.trim().length > 0).length;
  const text = parts.join("").replace(/[ \t]+/g, " ").trim();
  const firstWordWidth = firstWordEnd > x0 ? firstWordEnd - x0 : 0;
  return {
    x0: Number.isFinite(x0) ? x0 : 0,
    x1: Number.isFinite(x1) ? x1 : 0,
    y: nonEmptyCount > 0 ? ySum / nonEmptyCount : 0,
    height: maxH || bodyHeight,
    text,
    firstWordWidth,
  };
}

function groupIntoVisualLines(items: RawPdfItem[], bodyHeight: number): VisualLine[] {
  const nonEmpty = items.filter((it) => it.str.trim().length > 0);
  if (nonEmpty.length === 0) return [];
  const sorted = [...nonEmpty].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: { y: number; height: number; items: RawPdfItem[] }[] = [];

  for (const item of sorted) {
    const last = rows[rows.length - 1];
    const tol = Math.max(last?.height ?? bodyHeight, item.height) * 0.45;
    if (last && Math.abs(item.y - last.y) <= tol) {
      last.items.push(item);
      last.height = Math.max(last.height, item.height);
    } else {
      rows.push({ y: item.y, height: item.height, items: [item] });
    }
  }

  return rows
    .map((row) => joinLineItems(row.items, bodyHeight))
    .filter((line) => line.text.length > 0)
    .sort((a, b) => a.y - b.y);
}

/** Detects vertical column gutters from horizontal text runs in the page body band. */
function detectGutters(items: RawPdfItem[], pageWidth: number, pageHeight: number, bodyHeight: number): number[] {
  if (pageWidth <= 0 || pageHeight <= 0) return [];
  const body = items.filter(
    (it) => it.str.trim().length > 0 && it.y >= pageHeight * 0.06 && it.y <= pageHeight * 0.94,
  );
  if (body.length < 8) return [];

  // Merge adjacent pieces on the same line that are clearly within one column, not across a gutter.
  const sorted = [...body].sort((a, b) => a.y - b.y || a.x - b.x);
  const runs: { x0: number; x1: number; y: number }[] = [];
  for (const it of sorted) {
    const x0 = it.x;
    const x1 = it.x + Math.max(0, it.width);
    const prev = runs[runs.length - 1];
    if (
      prev &&
      Math.abs(it.y - prev.y) <= bodyHeight * 0.45 &&
      x0 - prev.x1 <= Math.max(6, bodyHeight * 0.95)
    ) {
      prev.x1 = Math.max(prev.x1, x1);
    } else {
      runs.push({ x0, x1, y: it.y });
    }
  }

  // Exclude full-width headings/rules so they do not mask a real column gutter.
  const columnRuns = runs.filter((r) => r.x1 - r.x0 < pageWidth * 0.62);
  if (columnRuns.length < 6) return [];

  const bins = 200;
  const counts = new Int32Array(bins);
  for (const run of columnRuns) {
    const b0 = Math.max(0, Math.min(bins - 1, Math.floor((run.x0 / pageWidth) * bins)));
    const b1 = Math.max(0, Math.min(bins - 1, Math.floor((run.x1 / pageWidth) * bins)));
    for (let b = b0; b <= b1; b += 1) counts[b] += 1;
  }

  const maxCross = Math.floor(columnRuns.length * 0.03);
  const minBin = Math.floor(bins * 0.22);
  const maxBin = Math.ceil(bins * 0.78);
  const minGapWidth = Math.max(8, bodyHeight * 1.1);
  const gutters: number[] = [];

  let b = minBin;
  while (b < maxBin) {
    if (counts[b] > maxCross) {
      b += 1;
      continue;
    }
    let end = b + 1;
    while (end < maxBin && counts[end] <= maxCross) end += 1;
    const g0 = (b / bins) * pageWidth;
    const g1 = (end / bins) * pageWidth;
    if (g1 - g0 >= minGapWidth) {
      const mid = (g0 + g1) / 2;
      const leftRuns = columnRuns.filter((r) => r.x1 <= g0 + 2);
      const rightRuns = columnRuns.filter((r) => r.x0 >= g1 - 2);
      const leftLines = new Set(leftRuns.map((r) => Math.round(r.y / Math.max(4, bodyHeight * 0.6)))).size;
      const rightLines = new Set(rightRuns.map((r) => Math.round(r.y / Math.max(4, bodyHeight * 0.6)))).size;
      if (leftLines >= 3 && rightLines >= 3) {
        const leftSpan = Math.max(...leftRuns.map((r) => r.x1)) - Math.min(...leftRuns.map((r) => r.x0));
        const rightSpan = Math.max(...rightRuns.map((r) => r.x1)) - Math.min(...rightRuns.map((r) => r.x0));
        if (leftSpan >= pageWidth * 0.18 && rightSpan >= pageWidth * 0.18) {
          gutters.push(mid);
        }
      }
    }
    b = end;
  }

  return gutters.slice(0, 2);
}

function combineLines(lines: VisualLine[]): VisualLine {
  const ordered = [...lines].sort((a, b) => a.x0 - b.x0);
  return {
    x0: ordered[0].x0,
    x1: Math.max(...ordered.map((l) => l.x1)),
    y: ordered.reduce((sum, l) => sum + l.y, 0) / ordered.length,
    height: Math.max(...ordered.map((l) => l.height)),
    text: ordered.map((l) => l.text).join(" "),
    firstWordWidth: ordered[0].firstWordWidth,
  };
}

/** Lifts split running heads, footers, or corner page numbers sitting in the page margin above/below columns. */
function liftMarginEdge(
  columns: VisualLine[][],
  side: "head" | "foot",
  pageHeight: number,
  bodyHeight: number,
): VisualLine | null {
  if (pageHeight <= 0 || columns.length < 2) return null;
  const edgeY =
    side === "head"
      ? Math.min(...columns.map((c) => c[0].y))
      : Math.max(...columns.map((c) => c[c.length - 1].y));
  if (side === "head" ? edgeY > pageHeight * 0.12 : edgeY < pageHeight * 0.88) return null;

  const matched: { col: VisualLine[]; line: VisualLine }[] = [];
  for (const col of columns) {
    const line = side === "head" ? col[0] : col[col.length - 1];
    if (Math.abs(line.y - edgeY) > bodyHeight * 0.6) continue;
    const neighbor = side === "head" ? col[1] : col[col.length - 2];
    const gap = neighbor ? Math.abs(neighbor.y - line.y) : Infinity;
    if (gap > bodyHeight * 1.8) matched.push({ col, line });
  }
  if (matched.length === 0) return null;
  if (matched.length === 1 && !isPageNumberLine(matched[0].line.text)) return null;

  for (const { col } of matched) {
    if (side === "head") col.shift();
    else col.pop();
  }
  return combineLines(matched.map((m) => m.line));
}

function buildPage(raw: RawPdfPage): BuiltPage {
  const nonEmpty = raw.items.filter((it) => it.str.trim().length > 0);
  const bodyHeight = median(nonEmpty.map((it) => it.height), 10);
  if (nonEmpty.length === 0) {
    return { page: raw.page, width: raw.width, bodyHeight, topSpan: [], columns: [], bottomSpan: [] };
  }

  const gutters = detectGutters(nonEmpty, raw.width, raw.height, bodyHeight);
  if (gutters.length === 0) {
    const lines = groupIntoVisualLines(nonEmpty, bodyHeight);
    return {
      page: raw.page,
      width: raw.width,
      bodyHeight,
      topSpan: [],
      columns: lines.length > 0 ? [lines] : [],
      bottomSpan: [],
    };
  }

  // Group same-line pieces within a word gap first so centered titles straddling a gutter stay whole.
  const sorted = [...nonEmpty].sort((a, b) => a.y - b.y || a.x - b.x);
  const runs: { x0: number; x1: number; y: number; items: RawPdfItem[] }[] = [];
  const wordGap = Math.max(6, bodyHeight * 0.95);
  for (const it of sorted) {
    const x0 = it.x;
    const x1 = it.x + Math.max(0, it.width);
    const prev = runs[runs.length - 1];
    if (prev && Math.abs(it.y - prev.y) <= bodyHeight * 0.45 && x0 - prev.x1 <= wordGap) {
      prev.x1 = Math.max(prev.x1, x1);
      prev.items.push(it);
    } else {
      runs.push({ x0, x1, y: it.y, items: [it] });
    }
  }

  const colItems: RawPdfItem[][] = Array.from({ length: gutters.length + 1 }, () => []);
  const spanItems: RawPdfItem[] = [];
  for (const run of runs) {
    const crosses = gutters.some((g) => run.x0 < g - 2 && run.x1 > g + 2);
    if (crosses) {
      spanItems.push(...run.items);
      continue;
    }
    const center = (run.x0 + run.x1) / 2;
    let col = 0;
    while (col < gutters.length && center > gutters[col]) col += 1;
    colItems[col].push(...run.items);
  }

  let columns = colItems.map((items) => groupIntoVisualLines(items, bodyHeight)).filter((c) => c.length > 0);
  const liftedHead = liftMarginEdge(columns, "head", raw.height, bodyHeight);
  columns = columns.filter((c) => c.length > 0);
  const liftedFoot = liftMarginEdge(columns, "foot", raw.height, bodyHeight);
  columns = columns.filter((c) => c.length > 0);

  const colTop = columns.length > 0 ? Math.min(...columns.map((c) => c[0].y)) : Infinity;
  const spanLines = groupIntoVisualLines(spanItems, bodyHeight);
  const topSpan = [...(liftedHead ? [liftedHead] : []), ...spanLines.filter((l) => l.y < colTop)].sort((a, b) => a.y - b.y);
  const bottomSpan = [...spanLines.filter((l) => l.y >= colTop), ...(liftedFoot ? [liftedFoot] : [])].sort((a, b) => a.y - b.y);

  return { page: raw.page, width: raw.width, bodyHeight, topSpan, columns, bottomSpan };
}

function pageEdgeLine(built: BuiltPage, side: "head" | "foot"): VisualLine | null {
  if (side === "head") {
    if (built.topSpan.length > 0) return built.topSpan[0];
    const firstCol = built.columns.find((c) => c.length > 0);
    return firstCol?.[0] ?? built.bottomSpan[0] ?? null;
  }
  if (built.bottomSpan.length > 0) return built.bottomSpan[built.bottomSpan.length - 1];
  for (let c = built.columns.length - 1; c >= 0; c -= 1) {
    const col = built.columns[c];
    if (col.length > 0) return col[col.length - 1];
  }
  return built.topSpan[built.topSpan.length - 1] ?? null;
}

function removePageEdgeLine(built: BuiltPage, side: "head" | "foot"): void {
  if (side === "head") {
    if (built.topSpan.length > 0) {
      built.topSpan.shift();
      return;
    }
    const firstCol = built.columns.find((c) => c.length > 0);
    if (firstCol) {
      firstCol.shift();
      return;
    }
    built.bottomSpan.shift();
    return;
  }
  if (built.bottomSpan.length > 0) {
    built.bottomSpan.pop();
    return;
  }
  for (let c = built.columns.length - 1; c >= 0; c -= 1) {
    const col = built.columns[c];
    if (col.length > 0) {
      col.pop();
      return;
    }
  }
  built.topSpan.pop();
}

function stripPdfRunningEdges(builtPages: BuiltPage[]): void {
  const pageNumbers = builtPages.map((p) => p.page);
  for (const side of ["head", "foot"] as const) {
    for (let pass = 0; pass < 2; pass += 1) {
      const edgeLines = builtPages.map((p) => pageEdgeLine(p, side));
      const flagged = findRunningEdges(
        edgeLines.map((l) => l?.text ?? null),
        pageNumbers,
      );
      let removed = false;
      for (let i = 0; i < builtPages.length; i += 1) {
        const line = edgeLines[i];
        if (!line) continue;
        // Drop detected running heads/footers and lone page numbers at page edges.
        if (flagged[i] || isPageNumberLine(line.text)) {
          removePageEdgeLine(builtPages[i], side);
          removed = true;
        }
      }
      if (!removed) break;
    }
  }
}

function columnBounds(
  lines: VisualLine[],
  fallbackWidth: number,
  fallbackLeft?: number,
): { left: number; right: number; width: number } {
  const widths = lines.map((l) => l.x1 - l.x0);
  const maxW = Math.max(0, ...widths);
  const substantial = lines.filter((l) => l.x1 - l.x0 >= maxW * 0.35);
  const measuredLeft = percentile((substantial.length > 0 ? substantial : lines).map((l) => l.x0), 0.2, lines[0].x0);
  // Short ending pages (1-2 lines) have too few lines to measure their own left margin reliably.
  const left =
    substantial.length < 3 && fallbackLeft !== undefined && Number.isFinite(fallbackLeft)
      ? Math.min(measuredLeft, fallbackLeft)
      : measuredLeft;
  const maxRight = Math.max(...lines.map((l) => l.x1));
  const right =
    lines.length >= 4
      ? percentile(lines.map((l) => l.x1), 0.9, maxRight)
      : Math.max(maxRight, left + fallbackWidth);
  return { left, right, width: Math.max(1, right - left) };
}

/** Skips obvious footnote lines at the foot of a column so lastFull measures the body line above them. */
function bodyEndIndex(col: VisualLine[], bodyHeight: number): number {
  let end = col.length - 1;
  if (end < 2) return end;
  const gaps: number[] = [];
  for (let i = 1; i < col.length; i += 1) {
    const d = col[i].y - col[i - 1].y;
    if (d > 0) gaps.push(d);
  }
  const leading = median(gaps, bodyHeight * 1.25);
  while (end >= 1) {
    const line = col[end];
    const gapAbove = line.y - col[end - 1].y;
    const smaller = line.height <= bodyHeight * 0.88;
    const markedAfterGap = gapAbove > leading * 1.4 && FOOTNOTE_LINE_LEAD.test(line.text);
    if (!smaller && !markedAfterGap) break;
    end -= 1;
  }
  return end;
}

function extractWordsAndSoftHyphens(lines: VisualLine[]): { words: string[]; softHyphens: [string, string][] } {
  const softHyphens: [string, string][] = [];
  const joinedLines: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const text = lines[i].text.replace(INLINE_SOFT_HYPHEN, (_m, l: string, r: string) => {
      softHyphens.push([l.toLowerCase(), r.toLowerCase()]);
      return l + r;
    });
    joinedLines.push(text);
  }

  // Merge in-page hyphenated line wraps so text-layer words match Document AI blocks.
  const combined: string[] = [];
  for (let i = 0; i < joinedLines.length; i += 1) {
    const cur = joinedLines[i];
    const next = joinedLines[i + 1];
    const hm = !cur.endsWith("--") ? TRAILING_HYPHEN.exec(cur) : null;
    const wm = hm && next ? LEADING_WORD.exec(next) : null;
    if (hm && wm) {
      if (hm[2] === "\u00AD") softHyphens.push([hm[1].toLowerCase(), wm[1].toLowerCase()]);
      combined.push(cur.slice(0, -1) + wm[1]);
      joinedLines[i + 1] = next.slice(wm[1].length).trimStart();
    } else {
      combined.push(cur);
    }
  }

  const words = combined.join(" ").match(WORD_TOKEN) ?? [];
  return { words, softHyphens };
}

/**
 * Extracts per-page layout evidence (reading-order words without running heads, column
 * indentation and full-line flags, and soft-hyphen pairs) from positioned PDF text items.
 */
export function extractPagesEvidence(rawPages: readonly RawPdfPage[]): PageEvidence[] {
  const built = rawPages.map(buildPage);
  stripPdfRunningEdges(built);

  const measuredWidths: number[] = [];
  const evenLefts: number[] = [];
  const oddLefts: number[] = [];
  for (const page of built) {
    const nonEmpty = page.columns.filter((c) => c.length > 0);
    for (const col of nonEmpty) {
      if (col.length >= 4) {
        const left = percentile(col.map((l) => l.x0), 0.2, col[0].x0);
        const right = percentile(col.map((l) => l.x1), 0.9, col[0].x1);
        if (right > left) measuredWidths.push(right - left);
        if (nonEmpty.length === 1) {
          (page.page % 2 === 0 ? evenLefts : oddLefts).push(left);
        }
      }
    }
  }
  const docMedianColWidth = median(measuredWidths, 0);
  const evenLeftFallback = evenLefts.length > 0 ? median(evenLefts, NaN) : NaN;
  const oddLeftFallback = oddLefts.length > 0 ? median(oddLefts, NaN) : NaN;

  return built.map((page, pIdx): PageEvidence => {
    const nonEmptyCols = page.columns.filter((c) => c.length > 0);
    const nextPage = built[pIdx + 1];
    const nextPageFirstCol = nextPage?.columns.find((c) => c.length > 0);
    const singleFallbackLeft =
      nonEmptyCols.length === 1
        ? page.page % 2 === 0
          ? Number.isFinite(evenLeftFallback)
            ? evenLeftFallback
            : oddLeftFallback
          : Number.isFinite(oddLeftFallback)
            ? oddLeftFallback
            : evenLeftFallback
        : undefined;

    const columns: ColumnEvidence[] = nonEmptyCols.map((col, cIdx) => {
      const bounds = columnBounds(col, docMedianColWidth, singleFallbackLeft);
      const first = col[0];
      const last = col[bodyEndIndex(col, page.bodyHeight)];
      const nextCol = nonEmptyCols[cIdx + 1] ?? nextPageFirstCol;
      const nextWordWidth = nextCol?.[0]?.firstWordWidth ?? 0;

      const indent = first.x0 - bounds.left;
      const firstIndented =
        indent >= Math.max(4, page.bodyHeight * 0.65) || first.height >= page.bodyHeight * 1.2;

      const fill = (last.x1 - bounds.left) / bounds.width;
      const wouldOverflow =
        nextWordWidth > 0 && last.x1 + page.bodyHeight * 0.25 + nextWordWidth > bounds.right + 2;
      const lastFull =
        (!last.text.endsWith("--") && TRAILING_HYPHEN.test(last.text)) ||
        fill >= 0.85 ||
        (fill >= 0.68 && wouldOverflow);

      const firstWords = (first.text.match(WORD_TOKEN) ?? []).slice(0, 4);
      const lastWords = (last.text.match(WORD_TOKEN) ?? []).slice(-4);
      return {
        firstIndented,
        lastFull,
        ...(firstWords.length > 0 ? { firstWords } : {}),
        ...(lastWords.length > 0 ? { lastWords } : {}),
      };
    });

    const orderedLines = [...page.topSpan, ...nonEmptyCols.flat(), ...page.bottomSpan];
    const { words, softHyphens } = extractWordsAndSoftHyphens(orderedLines);

    // Record soft hyphens sitting at the very end of this page before the first word of the next page.
    const nextOrdered = nextPage
      ? [...nextPage.topSpan, ...nextPage.columns.filter((c) => c.length > 0).flat(), ...nextPage.bottomSpan]
      : [];
    const lastPageLine = orderedLines[orderedLines.length - 1];
    const nextFirstLine = nextOrdered[0];
    if (lastPageLine && nextFirstLine) {
      const sm = TRAILING_SOFT_HYPHEN.exec(lastPageLine.text);
      const wm = sm ? LEADING_WORD.exec(nextFirstLine.text) : null;
      if (sm && wm) softHyphens.push([sm[1].toLowerCase(), wm[1].toLowerCase()]);
    }

    return {
      page: page.page,
      words,
      columns,
      ...(softHyphens.length > 0 ? { softHyphens } : {}),
    };
  });
}

/** Reads the title and author from the first PDF page using font size and top-of-page position. */
export function titleAndAuthorFromPdfPage(rawPage: RawPdfPage): { title: string; author: string } {
  const built = buildPage(rawPage);
  const lines = [...built.topSpan, ...(built.columns[0] ?? [])].filter((l) => !isPageNumberLine(l.text));
  if (lines.length === 0) return { title: "", author: "" };

  const opening: VisualLine[] = [];
  for (const line of lines.slice(0, 8)) {
    const words = line.text.split(/\s+/).filter(Boolean).length;
    const isProseLine =
      line.height < built.bodyHeight * 1.1 && (words >= 13 || line.text.length >= 90 || (words >= 5 && SENTENCE_END.test(line.text)));
    if (isProseLine) break;
    opening.push(line);
  }
  if (opening.length === 0) return { title: "", author: "" };

  let title = "";
  let afterTitle = 0;
  const maxH = Math.max(...opening.map((l) => l.height));

  if (maxH >= built.bodyHeight * 1.15) {
    const start = opening.findIndex((l) => l.height >= maxH * 0.92);
    if (start >= 0) {
      const parts: string[] = [];
      let idx = start;
      while (idx < opening.length && opening[idx].height >= maxH * 0.92 && parts.length < 3) {
        parts.push(opening[idx].text);
        idx += 1;
      }
      const cand = parts.join(" ").replace(/[.:,;]$/, "").trim();
      if (cand && cand.length <= 120 && !isJunkTitle(cand)) {
        title = cand;
        afterTitle = idx;
      }
    }
  } else {
    const first = opening[0].text.replace(/[.:,;]$/, "").trim();
    if (first && first.length <= 90 && first.split(/\s+/).length <= 12 && !authorFromLine(first) && !isJunkTitle(first)) {
      title = first;
      afterTitle = 1;
    }
  }

  let author = "";
  if (title) {
    for (let i = afterTitle; i < opening.length && i < afterTitle + 3; i += 1) {
      const found = authorFromLine(opening[i].text);
      if (found) {
        author = found;
        break;
      }
    }
  }

  return { title, author };
}
