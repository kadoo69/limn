import type { BookPage, PageBlock, TextRange } from "@/lib/types";
import { STOPWORDS } from "@/lib/verify/text";

type FlowBlock =
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "text"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "table"; rows: string[][]; headerRow: boolean };

interface DocWords {
  plain: Map<string, number>;
  hyphenated: Map<string, number>;
}

const MAX_EDGE_LINE_CHARS = 120;
const SHORT_LINE_CHARS = 80;
const MAX_VERSE_LINE_CHARS = 78;
const MAX_BLOCKS_PER_PAGE = 200;

const WORD_SCAN = /[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*/gu;
const TRAILING_HYPHEN = /([\p{L}\p{M}]+)([-\u2010\u00AD])$/u;
const LEADING_WORD = /^([\p{L}\p{M}]+)/u;
const LIST_LEAD = /^\s*(?:[-•*\u2013]\s+|\(?\d{1,3}[.)]\s+)/;
const SENTENCE_END = /[.!?\u0964\u0965\u2026]$/;
const COLON_OR_DASH_END = /(?::\s*[\u2014\u2013-]?|:)$/;
const TRAILING_CLOSERS = /[\s"'\u201D\u2019\u00BB\u203A)\]}\u2070\u00B9\u00B2\u00B3\u2074-\u2079*\u2020\u2021\u00A7]+$/;
const LEADING_OPENERS = /^[\s"'\u201C\u2018\u00AB\u2039(\[\u00BF\u00A1]+/;
const SHORT_ABBREV = /(?:\b(?:Mr|Mrs|Ms|Dr|St|Prof|Rev|Sr|Jr|No|Fig|Eq|e\.g|i\.e|vs)|\b[A-Z])\.$/;
const LOWER_START = /^\p{Ll}/u;
const UPPER_START = /^[\p{Lu}\p{Lt}]/u;
const LATIN_VOWEL = /[aeiouy]/i;
const HAS_LATIN = /\p{Script=Latin}/u;

const PURE_PAGE_NUM =
  /^[\s\u2013\u2014|\u2022\u00B7[\]()-]*?(?:(?:page|p\.?|pg\.?|\u092A\u0943\u0937\u094D\u0920|\u092A\u0943\.?|\u0BAA\u0B95\u0BCD\u0B95\u0BAE\u0BCD)\s*)?(?:\p{Nd}+(?:\s*(?:\/|of)\s*\p{Nd}+)?|[ivxlcdm]{2,6}|[ivx])[\s\u2013\u2014|\u2022\u00B7[\]()-]*$/iu;
const STRUCTURAL_LABEL =
  /^(?:chapter|section|sec\.?|part|unit|lesson|book|act|scene|exercise|question|problem|figure|fig\.?|table|\u0905\u0927\u094D\u092F\u093E\u092F|\u092D\u093E\u0917|\u0916\u0902\u0921|\u0907\u0915\u093E\u0908|\u092A\u093E\u0920|\u092A\u094D\u0930\u0936\u094D\u0928|\u0B85\u0BA4\u0BCD\u0BA4\u0BBF\u0BAF\u0BBE\u0BAF\u0BAE\u0BCD|\u0BAA\u0B95\u0BC1\u0BA4\u0BBF)\s+[\p{Nd}ivxlcdm]+$/iu;
const LEAD_PAGE_NUM =
  /^[\s\u2013\u2014|\u2022\u00B7[\]()-]*?(?:(?:page|p\.?|pg\.?|\u092A\u0943\u0937\u094D\u0920|\u092A\u0943\.?)\s*)?\p{Nd}+[\s\u2013\u2014|\u2022\u00B7[\]()-]+/iu;
const TRAIL_PAGE_NUM =
  /[\s\u2013\u2014|\u2022\u00B7[\]()-]+(?:(?:page|p\.?|pg\.?|\u092A\u0943\u0937\u094D\u0920|\u092A\u0943\.?)\s*)?\p{Nd}+[\s\u2013\u2014|\u2022\u00B7[\]()-]*$/iu;
const TRAILING_NOTE_START =
  /^(?:[\u2070\u00B9\u00B2\u00B3\u2074-\u2079]+|[*†‡§]\s|\[\d{1,3}\]\s|(?:fig(?:ure)?|table|plate|chart|diagram|map|\u091A\u093F\u0924\u094D\u0930|\u0924\u093E\u0932\u093F\u0915\u093E)\.?\s*\d)/i;

const SOLID_PREFIXES = new Set([
  "a", "ab", "ad", "al", "an", "be", "bi", "by", "can", "com", "con", "de",
  "dis", "em", "en", "for", "fore", "im", "in", "inter", "ir", "mis", "no",
  "ob", "on", "out", "over", "per", "pre", "pro", "re", "sub", "super", "sur",
  "to", "trans", "un", "under", "up", "with",
]);
const HYPHEN_PREFIXES = new Set([
  "self", "well", "half", "ill", "mid", "non", "anti", "ex", "all", "cross",
  "co", "vice", "quasi", "pseudo", "multi", "semi",
]);
const HYPHEN_SUFFIXES = new Set([
  "like", "free", "wide", "based", "proof", "style", "born", "made", "bound",
  "ridden", "driven",
]);
const SOLID_SUFFIXES =
  /^(?:s|es|ed|ing|er|ers|ier|iers|est|ly|al|ial|ic|ical|ive|ative|ous|ious|eous|ful|less|ness|ment|ments|tion|sion|ation|ition|ity|ty|ry|ary|ory|ery|able|ible|ant|ent|ance|ence|ism|ist|ize|ise|ized|ised|izing|ising|ate|ated|ating|fy|ify|ward|wards|wise|ship|hood|dom|age|ure|ture|some|teen|ties|fold|ling|let|ish|en|th|tant|tants|lar|larly)$/i;
const BOUND_RIGHT_END = /(?:ity|tion|sion|ment|ness|able|ible|ing|ed)$/i;

const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

const plainKey = (text: string) =>
  text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

/** True when a line holds only a page number, with optional decoration or "Page" prefix. */
export function isPageNumberLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 40) return false;
  // Single uppercase "I" is an English pronoun; only lowercase Roman "i" counts on its own.
  if (trimmed === "I" || trimmed === "V" || trimmed === "X") return false;
  return PURE_PAGE_NUM.test(trimmed);
}

/** Normalizes a candidate running head or foot line so changing page numbers share one key. */
function edgeKey(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > MAX_EDGE_LINE_CHARS) return null;
  if (isPageNumberLine(trimmed)) return "#";
  if (STRUCTURAL_LABEL.test(trimmed)) return trimmed.toLowerCase().replace(/\s+/g, " ");

  let body = trimmed.replace(LEAD_PAGE_NUM, "");
  // Keep numbers that follow a structural label like "Chapter 1", stripping only an outer page number.
  const withoutTrail = body.replace(TRAIL_PAGE_NUM, "");
  if (withoutTrail && !STRUCTURAL_LABEL.test(body)) body = withoutTrail;

  const key = body.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  return key.length > 0 ? key : null;
}

function extractBlocks(page: BookPage): FlowBlock[] {
  if (page.blocks && page.blocks.length > 0) {
    const out: FlowBlock[] = [];
    for (const block of page.blocks) {
      if (block.kind === "heading") {
        const text = page.text.slice(block.range[0], block.range[1]).trim();
        if (text) out.push({ kind: "heading", level: block.level, text });
      } else if (block.kind === "text") {
        const text = page.text.slice(block.range[0], block.range[1]).trim();
        if (text) out.push({ kind: "text", text });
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

function edgeLineOf(blocks: FlowBlock[], side: "head" | "foot"): string | null {
  const block = side === "head" ? blocks[0] : blocks[blocks.length - 1];
  if (!block || (block.kind !== "text" && block.kind !== "heading")) return null;
  const text = block.text.trim();
  if (!text) return null;
  const nl = side === "head" ? text.indexOf("\n") : text.lastIndexOf("\n");
  if (nl < 0) return text;
  return (side === "head" ? text.slice(0, nl) : text.slice(nl + 1)).trim();
}

function removeEdgeLine(blocks: FlowBlock[], side: "head" | "foot"): void {
  const idx = side === "head" ? 0 : blocks.length - 1;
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

/** Strips lines that repeat at the head or foot on at least three pages, or on every page of a short file. */
function stripRunningEdges(pages: { page: number; blocks: FlowBlock[] }[]): void {
  if (pages.length < 2) return;
  const threshold = pages.length < 3 ? pages.length : 3;

  for (const side of ["head", "foot"] as const) {
    // Up to two passes catch a page number and running head sitting on adjacent lines.
    for (let pass = 0; pass < 2; pass += 1) {
      const counts = new Map<string, number>();
      const pageKeys: (string | null)[] = pages.map(({ blocks }) => {
        const line = edgeLineOf(blocks, side);
        const key = line ? edgeKey(line) : null;
        if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
        return key;
      });
      const repeating = new Set<string>();
      for (const [key, count] of counts) {
        if (count >= threshold) repeating.add(key);
      }
      if (repeating.size === 0) break;
      let removed = false;
      pages.forEach((p, i) => {
        const key = pageKeys[i];
        if (key && repeating.has(key)) {
          removeEdgeLine(p.blocks, side);
          removed = true;
        }
      });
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
      const word = words[i];
      if (word.includes("-")) hyphenated.set(word, (hyphenated.get(word) ?? 0) + 1);
      else plain.set(word, (plain.get(word) ?? 0) + 1);
    }
  };
  for (const page of pages) {
    for (const block of page.blocks) {
      if (block.kind === "heading" || block.kind === "text") scan(block.text);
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

function isTrailingNote(block: FlowBlock): boolean {
  return block.kind === "text" && TRAILING_NOTE_START.test(block.text.trimStart());
}

function hasVowelOrNonLatin(word: string): boolean {
  return !HAS_LATIN.test(word) || LATIN_VOWEL.test(word);
}

/** Decides whether a hyphen at a line, column, or page break belongs to the word itself. */
function keepHyphen(left: string, right: string, hyphenChar: string, words: DocWords): boolean {
  if (hyphenChar === "\u00AD") return false;
  const l = left.toLowerCase();
  const r = right.toLowerCase();

  const joinedCount = words.plain.get(l + r) ?? 0;
  const hyphCount = words.hyphenated.get(`${l}-${r}`) ?? 0;
  if (hyphCount > 0 || joinedCount > 0) return hyphCount >= joinedCount && hyphCount > 0;

  if (l === r) return true;
  if (UPPER_START.test(right)) return true;
  if (HYPHEN_PREFIXES.has(l) && !SOLID_SUFFIXES.test(r) && r.length >= 2) return true;
  if (HYPHEN_SUFFIXES.has(r) && l.length >= 3 && !SOLID_PREFIXES.has(l)) return true;
  if (SOLID_PREFIXES.has(l) || SOLID_SUFFIXES.test(r)) return false;

  // Subtract 1 because the split halves themselves were scanned into words.plain.
  const leftSeen = (words.plain.get(l) ?? 0) - 1 > 0;
  const rightSeen = (words.plain.get(r) ?? 0) - 1 > 0;
  if (leftSeen && rightSeen && !STOPWORDS.has(l) && !STOPWORDS.has(r)) return true;
  if (
    leftSeen &&
    !STOPWORDS.has(l) &&
    l.length >= 4 &&
    r.length >= 4 &&
    !BOUND_RIGHT_END.test(r) &&
    hasVowelOrNonLatin(r)
  ) {
    return true;
  }
  if (
    rightSeen &&
    !STOPWORDS.has(r) &&
    r.length >= 3 &&
    !BOUND_RIGHT_END.test(r) &&
    l.length >= 3 &&
    !STOPWORDS.has(l) &&
    hasVowelOrNonLatin(l)
  ) {
    return true;
  }
  return false;
}

function joinBlockText(prev: string, next: string, getWords: () => DocWords): string {
  const a = prev.trimEnd();
  const b = next.trimStart();
  const hm = !a.endsWith("--") ? TRAILING_HYPHEN.exec(a) : null;
  const wm = hm ? LEADING_WORD.exec(b) : null;
  if (hm && wm) {
    const keep = hm[2] === "\u00AD" ? false : keepHyphen(hm[1], wm[1], hm[2], getWords());
    return keep ? `${a.slice(0, -1)}-${b}` : `${a.slice(0, -1)}${b}`;
  }
  return `${a} ${b}`;
}

interface JoinContext {
  samePage: boolean;
  inShortRun: boolean;
  afterHeaderOrStart: boolean;
}

function shouldJoin(prev: FlowBlock, next: FlowBlock, ctx: JoinContext): boolean {
  if (prev.kind !== "text" || next.kind !== "text") return false;
  const a = prev.text.trim();
  const b = next.text.trim();
  if (!a || !b) return false;
  if (LIST_LEAD.test(b)) return false;
  if (isTrailingNote(prev) || isTrailingNote(next)) return false;
  if (endsSentence(a)) return false;
  if (isVerseBlock(a) || isVerseBlock(b)) return false;

  const hasHyphen = endsWithBreakHyphen(a);
  const nextLower = startsLower(b);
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

  // Across a page end: guard against joining an untagged title/byline onto a new paragraph.
  if (isShortStandaloneLine(a) && nextUpper) return false;
  if (STRUCTURAL_LABEL.test(a) && !nextLower) return false;
  if (ctx.afterHeaderOrStart && isShortStandaloneLine(a) && countWords(a) <= 2 && !nextLower && !hasHyphen) {
    return false;
  }
  return true;
}

function shortRunFlags(blocks: FlowBlock[]): boolean[] {
  const short = blocks.map(
    (b) => b.kind === "text" && !isTrailingNote(b) && !b.text.includes("\n") && b.text.trim().length <= 75 && !endsWithBreakHyphen(b.text),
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

function joinWithinPage(blocks: FlowBlock[], getWords: () => DocWords): FlowBlock[] {
  const shortRuns = shortRunFlags(blocks);
  const merged: FlowBlock[] = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const prev = merged[merged.length - 1];
    const beforePrev = merged[merged.length - 2];
    const afterHeaderOrStart = merged.length === 1 || beforePrev?.kind === "heading";
    if (
      prev &&
      shouldJoin(prev, block, {
        samePage: true,
        inShortRun: shortRuns[i - 1] || shortRuns[i],
        afterHeaderOrStart,
      })
    ) {
      merged[merged.length - 1] = { kind: "text", text: joinBlockText((prev as { kind: "text"; text: string }).text, (block as { kind: "text"; text: string }).text, getWords) };
    } else {
      merged.push(block);
    }
  }
  return merged;
}

function serializePage(pageNum: number, flowBlocks: FlowBlock[]): BookPage {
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
    } else if (block.kind === "text") {
      const text = block.text.trim();
      if (!text) continue;
      sep();
      const start = cursor;
      chunks.push(text);
      cursor += text.length;
      blocks.push({ kind: "text", range: [start, cursor] });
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
  };
}

/**
 * Strips repeating running heads/footers and rejoins paragraphs broken across column or page ends.
 * Each rejoined paragraph stays on the page where it began; pages that empty out are omitted, and
 * surviving pages keep their original page numbers with exact block ranges.
 */
export function joinPages(pages: BookPage[]): BookPage[] {
  if (pages.length === 0) return [];
  const working = pages.map((page) => ({ page: page.page, blocks: extractBlocks(page) }));
  stripRunningEdges(working);
  let cachedWords: DocWords | null = null;
  const getWords = () => (cachedWords ??= collectDocWords(working));

  const out: { page: number; blocks: FlowBlock[] }[] = [];
  for (const current of working) {
    const blocks = joinWithinPage(current.blocks, getWords);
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
        if (
          prevBlock &&
          shouldJoin(prevBlock, blocks[0], {
            samePage: false,
            inShortRun: false,
            afterHeaderOrStart,
          })
        ) {
          prevPage.blocks[bodyIdx] = {
            kind: "text",
            text: joinBlockText(
              (prevBlock as { kind: "text"; text: string }).text,
              (blocks[0] as { kind: "text"; text: string }).text,
              getWords,
            ),
          };
          blocks.shift();
        }
      }
    }

    if (blocks.length > 0) out.push({ page: current.page, blocks });
  }

  return out
    .map(({ page, blocks }) => serializePage(page, blocks))
    .filter((page) => page.text.length > 0);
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
    if (block.kind === "list" || block.kind === "table") break;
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
