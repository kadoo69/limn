import type { BookPage, ConceptEdge, ConceptNode, Lang, PageBlock, Topic } from "@/lib/types";
import { frontMatterOf } from "@/lib/flow";
import { askingTopic } from "@/lib/socratic/questions";
import { extractContentWords, STOPWORDS } from "@/lib/verify/text";

const WORDS_A_MINUTE = 200;
const MIN_PART_WORDS = 700;
const MAX_PART_WORDS = 1_690;
const ORPHAN_WORDS = 350;
const MAX_ORPHAN_MERGE_WORDS = 1_850;
/** Matches IdeaTree's limit so the tree can always be drawn for normal chapters. */
const TREE_MAX_POINTS = 24;
const MIN_POINTS_PER_PART = 2;
const TARGET_MIN_POINTS = 3;
const TARGET_MAX_POINTS = 5;

const WORD_RE = /[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*/gu;
const GENERIC_TITLE =
  /^(?:section|sec\.?|part|chapter|ch\.?|unit|lesson|topic|point|idea|page|excerpt|untitled|segment|passage|\u0905\u0927\u094D\u092F\u093E\u092F|\u092D\u093E\u0917|\u0916\u0902\u0921|\u0907\u0915\u093E\u0908|\u092A\u093E\u0920|\u0935\u093F\u0937\u092F|\u092C\u093F\u0902\u0926\u0941|\u092C\u093F\u0928\u094D\u0926\u0941|\u0935\u093F\u091A\u093E\u0930|\u0BAA\u0B95\u0BC1\u0BA4\u0BBF|\u0B85\u0BA4\u0BCD\u0BA4\u0BBF\u0BAF\u0BBE\u0BAF\u0BAE\u0BCD)[\s:.#-]*[\d\u0966-\u096Fivxlcdm]*$/iu;
const TRAILING_NUM = /\s+(?:part\s+|#)?(\d{1,2}|[ivx]{1,4})$/i;
const MORPH_SUFFIX =
  /^(?:|e|s|es|ed|ing|er|ers|est|y|ly|al|ial|ic|ical|ive|ous|ful|less|ness|ment|tion|sion|ation|ition|ity|ance|ence|ant|ent|able|ible|ism|ist|ize|ise|ate|ry|ary|ory)$/i;
const SENTENCE_END = /[.!?\u0964\u0965]["'\u201D\u2019)\]]*$/;

export interface ChapterShape {
  topics: Topic[];
  nodes: ConceptNode[];
  edges: ConceptEdge[];
}

const normTitle = (text: string) =>
  text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

const countWords = (text: string) => text.match(/\S+/g)?.length ?? 0;

function slugify(raw: string, max: number): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, max);
}

/** First few words of a passage, up to a natural pause, as a fallback title. */
export function titleFromPassage(passage: string): string {
  const words = passage
    .trim()
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .split(/[,;:.!?\u0964\u2014|]/)[0]
    .trim()
    .split(/\s+/)
    .slice(0, 6)
    .join(" ")
    .replace(
      /(?:\s+(?:of|the|an?|to|and|or|in|on|at|by|for|with|from|that|which|is|are|as|its?|his|her|their))+$/i,
      "",
    )
    .slice(0, 80);
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "";
}

/** Damerau-Levenshtein edit distance, bounded so far-apart words fail quickly. */
function editDistance(a: string, b: string, limit: number): number {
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

function commonPrefix(a: string, b: string): number {
  const len = Math.min(a.length, b.length);
  let i = 0;
  while (i < len && a[i] === b[i]) i += 1;
  return i;
}

function charOverlap(a: string, b: string): number {
  const counts = new Map<string, number>();
  for (const ch of a) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let shared = 0;
  for (const ch of b) {
    const left = counts.get(ch) ?? 0;
    if (left > 0) {
      shared += 1;
      counts.set(ch, left - 1);
    }
  }
  return (2 * shared) / Math.max(1, a.length + b.length);
}

/** True when two words share a long stem and differ only by standard suffixes (e.g. inheritance / inherited). */
function isCleanDerivation(a: string, b: string): boolean {
  const pre = commonPrefix(a, b);
  if (pre < 4) return false;
  return MORPH_SUFFIX.test(a.slice(pre)) && MORPH_SUFFIX.test(b.slice(pre));
}

function pageVocabulary(text: string): Map<string, string> {
  const vocab = new Map<string, string>();
  for (const match of text.matchAll(WORD_RE)) {
    const raw = match[0];
    const low = raw.toLowerCase();
    if (!vocab.has(low)) vocab.set(low, raw);
  }
  return vocab;
}

function applyCase(original: string, replacement: string): string {
  if (/^\p{Lu}/u.test(original) && /^\p{Ll}/u.test(replacement)) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

/** Finds a spelling repair on the page when a title word is a typo or glitched token of a page word. */
function nearestPageWord(word: string, vocab: Map<string, string>): string | null {
  const low = word.toLowerCase();
  const exact = vocab.get(low);
  if (exact !== undefined) return applyCase(word, exact);
  if (STOPWORDS.has(low) || low.length < 4) return null;

  let best: { candidate: string; score: number } | null = null;
  for (const [candLow, candRaw] of vocab) {
    if (candLow.length < 4 || Math.abs(candLow.length - low.length) > 3) continue;
    if (isCleanDerivation(low, candLow)) return null;

    const distLimit = low.length >= 7 ? 2 : low.length >= 5 ? 1 : 0;
    const dist = distLimit > 0 ? editDistance(low, candLow, distLimit) : 99;
    const pre = commonPrefix(low, candLow);
    const overlap = pre >= 4 ? charOverlap(low, candLow) : 0;

    let score = 0;
    if (dist <= distLimit) {
      score = 100 - dist * 20 + pre;
    } else if (pre >= 4 && Math.abs(low.length - candLow.length) <= 2 && overlap >= 0.65) {
      score = 50 + pre * 4 + overlap * 20;
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { candidate: candRaw, score };
    }
  }
  return best ? applyCase(word, best.candidate) : null;
}

/** Strips bogus trailing numbers, fixes misspelled words from the page, and replaces generic labels. */
export function repairTitle(title: string, passage: string, pageText: string): string {
  let clean = title.trim().replace(/\s+/g, " ");
  const numMatch = TRAILING_NUM.exec(clean);
  if (numMatch && !new RegExp(`\\b${numMatch[1]}\\b`, "i").test(passage)) {
    clean = clean.slice(0, numMatch.index).trim();
  }
  if (!clean || clean.length < 2 || GENERIC_TITLE.test(clean)) {
    const derived = titleFromPassage(passage);
    if (derived.length >= 2) return derived;
  }

  const vocab = pageVocabulary(`${passage} ${pageText}`);
  const fixed = clean.replace(WORD_RE, (token) => nearestPageWord(token, vocab) ?? token);

  const stems = new Set(extractContentWords(`${passage} ${pageText}`).map((w) => w.slice(0, 4)));
  const titleWords = extractContentWords(fixed);
  const grounded = titleWords.length === 0 || titleWords.some((w) => stems.has(w.slice(0, 4)));
  if (!grounded) {
    const derived = titleFromPassage(passage);
    if (derived.length >= 2) return derived;
  }
  return fixed.slice(0, 80);
}

const contentSet = (text: string) => new Set(extractContentWords(text));
const overlapShare = (a: string, b: string) => {
  const [x, y] = [contentSet(a), contentSet(b)];
  let shared = 0;
  for (const w of x) if (y.has(w)) shared += 1;
  return shared / Math.max(1, Math.min(x.size, y.size));
};

const isTableRow = (text: string) => text.includes("\t");

function samePoint(a: ConceptNode, b: ConceptNode): boolean {
  if (isTableRow(a.verbatimPassage) && isTableRow(b.verbatimPassage)) {
    return a.verbatimPassage.split("\t")[0].trim() === b.verbatimPassage.split("\t")[0].trim();
  }
  const passageHit = overlapShare(a.verbatimPassage, b.verbatimPassage);
  if (passageHit >= 0.7) return true;
  if (passageHit >= 0.45 && overlapShare(a.keyMechanism, b.keyMechanism) >= 0.6) return true;
  return false;
}

interface SimpleBlock {
  page: number;
  kind: PageBlock["kind"];
  text: string;
  words: number;
  start: number;
  end: number;
}

function layoutBlocks(pages: BookPage[], bookTitle: string): SimpleBlock[] {
  const titleNorm = normTitle(bookTitle);
  const firstFront = frontMatterOf(pages[0], bookTitle).frontIndices;
  const out: SimpleBlock[] = [];

  pages.forEach((page, pageIdx) => {
    const blocks: PageBlock[] =
      page.blocks && page.blocks.length > 0
        ? page.blocks
        : [...page.text.matchAll(/\S[\s\S]*?(?=\n\s*\n|$(?![\s\S]))/g)].map(
            (m): PageBlock => ({
              kind: "text",
              range: [m.index, m.index + m[0].length],
            }),
          );
    blocks.forEach((block, i) => {
      if (pageIdx === 0 && firstFront.has(i)) return;
      const text = page.text.slice(block.range[0], block.range[1]).trim();
      if (!text) return;
      if (block.kind === "heading" && titleNorm && normTitle(text) === titleNorm) return;
      out.push({
        page: page.page,
        kind: block.kind,
        text,
        words: countWords(text),
        start: block.range[0],
        end: block.range[1],
      });
    });
  });

  return out;
}

function blockIndexOfNode(node: ConceptNode, blocks: SimpleBlock[], pages: BookPage[]): number {
  const passage = node.verbatimPassage.trim();
  if (!passage) return -1;
  const page =
    pages.find((p) => p.page === node.pageNumber && p.text.includes(passage)) ??
    pages.find((p) => p.text.includes(passage));
  if (page) {
    const start = page.text.indexOf(passage);
    const end = start + passage.length;
    const hit = blocks.findIndex((b) => b.page === page.page && b.start < end && b.end > start);
    if (hit >= 0) return hit;
  }
  const loose = new RegExp(
    passage.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+"),
  );
  for (const bIndex of blocks.keys()) {
    const b = blocks[bIndex];
    if (node.pageNumber !== null && b.page !== node.pageNumber) continue;
    if (loose.test(b.text)) return bIndex;
  }
  return blocks.findIndex((b) => loose.test(b.text));
}

function pointQuality(node: ConceptNode, edgeNodes: Set<string>): number {
  let score = 0;
  const p = node.verbatimPassage.trim();
  const fact = node.keyMechanism.trim();
  if (p.length >= 40 && p.length <= 185) score += 2;
  if (!/[-,\u2014]$/.test(p) && !/^\p{Ll}/u.test(p)) score += 2;
  if (SENTENCE_END.test(fact) && !/^\p{Ll}/u.test(fact)) score += 2;
  if (edgeNodes.has(node.id)) score += 1;
  if (node.title.length >= 4 && !GENERIC_TITLE.test(node.title)) score += 1;
  return score;
}

/** Picks k spread-out, high-quality points in reading order, favoring the opening block for bucket 0. */
function selectPoints(
  points: ConceptNode[],
  cap: number,
  blockOf: Map<string, number>,
  edgeNodes: Set<string>,
  preferFirstBlock: boolean,
): ConceptNode[] {
  if (points.length <= cap) return points;
  const firstBlock = Math.min(...points.map((p) => blockOf.get(p.id) ?? Infinity));
  const picked: ConceptNode[] = [];
  for (let b = 0; b < cap; b += 1) {
    const from = Math.floor((b * points.length) / cap);
    const to = Math.max(from + 1, Math.floor(((b + 1) * points.length) / cap));
    let best = points[from];
    let bestScore = -Infinity;
    for (let i = from; i < to; i += 1) {
      const cand = points[i];
      let s = pointQuality(cand, edgeNodes);
      // Keep an anchor in the part's opening block so the part starts at its heading or paragraph.
      if (b === 0 && preferFirstBlock && blockOf.get(cand.id) === firstBlock) s += 4;
      if (s > bestScore) {
        bestScore = s;
        best = cand;
      }
    }
    picked.push(best);
  }
  return picked;
}

interface WorkingPart {
  topic: Topic;
  points: ConceptNode[];
  startBlock: number;
  startsAtHeading: boolean;
  words: number;
  merged: boolean;
}

function computeSpans(parts: WorkingPart[], blocks: SimpleBlock[]): void {
  if (blocks.length === 0) return;
  let taken = -1;
  const cuts = parts.map((part, i) => {
    const last = Math.max(0, blocks.length - (parts.length - i));
    const desired = part.startBlock >= 0 ? part.startBlock : taken + 1;
    taken = i === 0 ? 0 : Math.max(taken + 1, Math.min(desired, last));
    return taken;
  });
  parts.forEach((part, i) => {
    const own = blocks.slice(cuts[i], cuts[i + 1] ?? blocks.length);
    part.words = own.reduce((sum, b) => sum + b.words, 0);
    part.startsAtHeading = own[0]?.kind === "heading";
  });
}

function isUsablePartTitle(title: string, bookTitleNorm: string): boolean {
  const norm = normTitle(title);
  if (!norm || norm.length < 2) return false;
  if (GENERIC_TITLE.test(title.trim())) return false;
  if (bookTitleNorm && norm === bookTitleNorm) return false;
  return true;
}

function pickMergedTitle(a: WorkingPart, b: WorkingPart, bookTitleNorm: string): { title: string; question: string; fromBook: boolean } {
  const aOk = isUsablePartTitle(a.topic.title, bookTitleNorm);
  const bOk = isUsablePartTitle(b.topic.title, bookTitleNorm);
  if (a.topic.fromBook && aOk) return { title: a.topic.title, question: a.topic.question, fromBook: true };
  if (b.topic.fromBook && bOk) return { title: b.topic.title, question: b.topic.question, fromBook: true };
  if (aOk && !bOk) return { title: a.topic.title, question: a.topic.question, fromBook: false };
  if (bOk && !aOk) return { title: b.topic.title, question: b.topic.question, fromBook: false };
  const primary = b.words > a.words * 1.25 ? b : a;
  return { title: primary.topic.title, question: primary.topic.question, fromBook: false };
}

function repairPartTitle(
  part: WorkingPart,
  bookTitleNorm: string,
  blocks: SimpleBlock[],
  pageByNum: Map<number, string>,
  seenTitles: Set<string>,
): string {
  const pageText = [
    ...new Set(part.points.map((p) => p.pageNumber ?? part.topic.page)),
  ]
    .map((num) => pageByNum.get(num) ?? "")
    .join(" ");
  const combinedPassage = part.points.map((p) => p.verbatimPassage).join(" ");

  let candidate = part.topic.title.trim().replace(/\s+/g, " ");
  const numMatch = TRAILING_NUM.exec(candidate);
  if (numMatch && !new RegExp(`\\b${numMatch[1]}\\b`, "i").test(combinedPassage)) {
    candidate = candidate.slice(0, numMatch.index).trim();
  }
  if (candidate) {
    const vocab = pageVocabulary(`${combinedPassage} ${pageText}`);
    candidate = candidate.replace(WORD_RE, (token) => nearestPageWord(token, vocab) ?? token);
  }

  const accept = (value: string) =>
    isUsablePartTitle(value, bookTitleNorm) && !seenTitles.has(normTitle(value));

  if (accept(candidate)) return candidate;

  // Prefer a real heading at the start of the part when one exists.
  const openBlock = part.startBlock >= 0 ? blocks[part.startBlock] : undefined;
  if (openBlock?.kind === "heading" && accept(openBlock.text)) return openBlock.text.slice(0, 120);

  // Otherwise use the first distinct point title that names the subject.
  for (const point of part.points) {
    if (accept(point.title)) return point.title;
  }
  for (const point of part.points) {
    const fromLine = titleFromPassage(point.verbatimPassage);
    if (accept(fromLine)) return fromLine;
  }
  return candidate || part.points[0]?.title || part.topic.title;
}

function pointBudgets(parts: WorkingPart[]): number[] {
  const n = parts.length;
  if (n === 0) return [];
  if (n > 12) return parts.map(() => MIN_POINTS_PER_PART);

  const minEach = n <= 8 ? TARGET_MIN_POINTS : MIN_POINTS_PER_PART;
  const maxEach = Math.min(TARGET_MAX_POINTS, Math.floor(TREE_MAX_POINTS / n));
  const base = Math.max(minEach, Math.min(TARGET_MAX_POINTS, maxEach));
  const budgets = parts.map((p) => {
    const minutes = p.words / WORDS_A_MINUTE;
    const ideal = minutes >= 6.5 ? 5 : 4;
    return Math.min(base, Math.max(minEach, ideal));
  });

  // Never exceed TREE_MAX_POINTS total when within 12 parts so IdeaTree can be drawn.
  let total = budgets.reduce((s, x) => s + x, 0);
  while (total > TREE_MAX_POINTS) {
    let widest = -1;
    for (let i = 0; i < n; i += 1) {
      if (budgets[i] > minEach && (widest < 0 || budgets[i] > budgets[widest])) widest = i;
    }
    if (widest < 0) break;
    budgets[widest] -= 1;
    total -= 1;
  }
  return budgets;
}

/**
 * Cleans titles, drops twin points, merges short neighbouring parts into 4 to 8 minute stretches,
 * budgets 3 to 5 points per part (at most 24 for IdeaTree), and assigns distinct clean ids.
 */
export function shapeParts(
  chapter: ChapterShape,
  pages: BookPage[],
  opts: { bookTitle: string; language: Lang },
): ChapterShape {
  if (chapter.topics.length === 0 || chapter.nodes.length === 0) return chapter;

  const bookTitleNorm = normTitle(opts.bookTitle);
  const pageByNum = new Map(pages.map((p) => [p.page, p.text]));
  const blocks = layoutBlocks(pages, opts.bookTitle);
  const totalWords = blocks.reduce((sum, b) => sum + b.words, 0);

  const byId = new Map(chapter.nodes.map((n) => [n.id, n]));
  const blockOf = new Map<string, number>();
  for (const node of chapter.nodes) {
    blockOf.set(node.id, blockIndexOfNode(node, blocks, pages));
  }

  // Repair every point title against its passage and page, and drop chapter-wide twin points.
  const keptGlobal: ConceptNode[] = [];
  const droppedToKept = new Map<string, string>();
  const rawParts: WorkingPart[] = [];

  for (const topic of chapter.topics) {
    const own: ConceptNode[] = [];
    for (const id of topic.nodeIds) {
      const node = byId.get(id);
      if (!node) continue;
      const pageText = pageByNum.get(node.pageNumber ?? topic.page) ?? "";
      const repairedTitle = repairTitle(node.title, node.verbatimPassage, pageText);
      const candidate: ConceptNode = { ...node, title: repairedTitle };

      const twin = keptGlobal.find((prev) => samePoint(prev, candidate));
      if (twin) {
        droppedToKept.set(candidate.id, twin.id);
        continue;
      }
      keptGlobal.push(candidate);
      own.push(candidate);
    }
    if (own.length === 0) continue;

    own.sort((a, b) => {
      const ba = blockOf.get(a.id) ?? Infinity;
      const bb = blockOf.get(b.id) ?? Infinity;
      if (ba !== bb) return ba - bb;
      return (a.pageNumber ?? Infinity) - (b.pageNumber ?? Infinity);
    });

    const firstBlock = own.reduce((min, n) => {
      const b = blockOf.get(n.id) ?? -1;
      return b >= 0 && (min < 0 || b < min) ? b : min;
    }, -1);
    let startBlock = firstBlock;
    while (startBlock > 0 && blocks[startBlock - 1]?.kind === "heading") startBlock -= 1;

    rawParts.push({
      topic,
      points: own,
      startBlock,
      startsAtHeading: startBlock >= 0 && blocks[startBlock]?.kind === "heading",
      words: 0,
      merged: false,
    });
  }

  if (rawParts.length === 0) return chapter;

  rawParts.sort((a, b) => {
    const sa = a.startBlock >= 0 ? a.startBlock : Infinity;
    const sb = b.startBlock >= 0 ? b.startBlock : Infinity;
    if (sa !== sb) return sa - sb;
    return a.topic.page - b.topic.page;
  });

  computeSpans(rawParts, blocks);

  // Merge short neighbours on real chapters; leave tiny 1-page multi-heading sheets as they are.
  const shouldBalance = totalWords >= 400 || rawParts.length > 4 || keptGlobal.length > TREE_MAX_POINTS;
  const parts = [...rawParts];

  // A short part that no neighbour has room for begins earlier, at an idea near the end of the part before it.
  const beginEarlier = (at: number): boolean => {
    const curr = parts[at];
    const prev = parts[at - 1];
    if (!prev || curr.topic.fromBook || curr.startBlock < 0) return false;
    for (let k = prev.points.length - 1; k >= MIN_POINTS_PER_PART; k -= 1) {
      const from = blockOf.get(prev.points[k].id) ?? -1;
      if (from <= prev.startBlock || from >= curr.startBlock) continue;
      const moved = blocks.slice(from, curr.startBlock).reduce((sum, b) => sum + b.words, 0);
      if (prev.words - moved < MIN_PART_WORDS) return false;
      if (curr.words + moved < MIN_PART_WORDS) continue;
      curr.points = [...prev.points.slice(k), ...curr.points];
      prev.points = prev.points.slice(0, k);
      curr.startBlock = from;
      computeSpans(parts, blocks);
      return true;
    }
    return false;
  };

  if (shouldBalance && parts.length > 1) {
    const leftShort = new Set<WorkingPart>();
    while (parts.length > 1) {
      let shortIdx = -1;
      for (let i = 0; i < parts.length; i += 1) {
        if (parts[i].words >= MIN_PART_WORDS || leftShort.has(parts[i])) continue;
        if (shortIdx < 0 || parts[i].words < parts[shortIdx].words) shortIdx = i;
      }
      if (shortIdx < 0) break;

      const curr = parts[shortIdx];
      const maxCombined = curr.words < ORPHAN_WORDS ? MAX_ORPHAN_MERGE_WORDS : MAX_PART_WORDS;
      const canMerge = (a: WorkingPart, b: WorkingPart) =>
        !(a.topic.fromBook && b.topic.fromBook) && a.words + b.words <= maxCombined;

      const leftOk = shortIdx > 0 && canMerge(parts[shortIdx - 1], curr);
      const rightOk = shortIdx < parts.length - 1 && canMerge(curr, parts[shortIdx + 1]);
      if (!leftOk && !rightOk) {
        if (!beginEarlier(shortIdx)) leftShort.add(curr);
        continue;
      }

      let mergeAt: number;
      if (leftOk && rightOk) {
        const left = parts[shortIdx - 1];
        const right = parts[shortIdx + 1];
        if (curr.startsAtHeading && !right.startsAtHeading) mergeAt = shortIdx;
        else if (right.startsAtHeading && !curr.startsAtHeading) mergeAt = shortIdx - 1;
        else mergeAt = left.words <= right.words ? shortIdx - 1 : shortIdx;
      } else {
        mergeAt = leftOk ? shortIdx - 1 : shortIdx;
      }

      const first = parts[mergeAt];
      const second = parts[mergeAt + 1];
      const picked = pickMergedTitle(first, second, bookTitleNorm);
      const combinedPoints = [...first.points, ...second.points];
      parts.splice(mergeAt, 2, {
        topic: { ...first.topic, ...picked },
        points: combinedPoints,
        startBlock: first.startBlock,
        startsAtHeading: first.startsAtHeading,
        words: first.words + second.words,
        merged: true,
      });
      computeSpans(parts, blocks);
    }
  }

  // Budget points per part and drop excess points evenly across reading order.
  const edgeNodes = new Set(chapter.edges.flatMap((e) => [e.from, e.to]));
  const budgets = shouldBalance ? pointBudgets(parts) : parts.map((p) => p.points.length);
  parts.forEach((part, i) => {
    const isTablePart = part.points.some((p) => isTableRow(p.verbatimPassage));
    const cap = isTablePart ? Math.max(budgets[i], part.points.length) : budgets[i];
    part.points = selectPoints(part.points, cap, blockOf, edgeNodes, i > 0);
  });

  // Deduplicate point titles across the chapter so no two points share a title.
  const seenPointTitles = new Set<string>();
  for (const part of parts) {
    for (const point of part.points) {
      const key = normTitle(point.title);
      if (key && !seenPointTitles.has(key)) {
        seenPointTitles.add(key);
        continue;
      }
      const fresh = titleFromPassage(point.verbatimPassage);
      if (fresh && !seenPointTitles.has(normTitle(fresh))) {
        point.title = fresh;
        seenPointTitles.add(normTitle(fresh));
      } else {
        const words = point.verbatimPassage.trim().split(/\s+/).slice(0, 7).join(" ").slice(0, 80);
        if (words) {
          point.title = words.charAt(0).toUpperCase() + words.slice(1);
          seenPointTitles.add(normTitle(point.title));
        }
      }
    }
  }

  // Repair part titles, ensure unique clean ids, and update questions for merged or retitled parts.
  const seenPartTitles = new Set<string>();
  const usedTopicIds = new Set<string>();
  const usedNodeIds = new Set<string>();
  const idMap = new Map<string, string>(droppedToKept);
  const finalTopics: Topic[] = [];
  const finalNodes: ConceptNode[] = [];

  parts.forEach((part, tIdx) => {
    const title = repairPartTitle(part, bookTitleNorm, blocks, pageByNum, seenPartTitles);
    seenPartTitles.add(normTitle(title));
    const titleChanged = normTitle(title) !== normTitle(part.topic.title);

    const topicSlug = slugify(title, 32) || `part_${tIdx + 1}`;
    let topicId = part.merged || titleChanged ? `t${tIdx + 1}_${topicSlug}` : part.topic.id;
    while (usedTopicIds.has(topicId)) topicId = `${topicId}_x`;
    usedTopicIds.add(topicId);

    // Detect if the model reused the same slug across multiple points in this part.
    const rawSuffixes = part.points.map((p) => p.id.replace(/^t\d+_p\d+_/, ""));
    const suffixCounts = new Map<string, number>();
    for (const s of rawSuffixes) suffixCounts.set(s, (suffixCounts.get(s) ?? 0) + 1);

    const nodeIds: string[] = [];
    part.points.forEach((point, pIdx) => {
      const oldSuffix = rawSuffixes[pIdx];
      const badSuffix =
        !oldSuffix ||
        (suffixCounts.get(oldSuffix) ?? 0) > 1 ||
        (topicSlug.length >= 6 && oldSuffix.startsWith(topicSlug.slice(0, 16)));
      let newId = point.id;
      if (badSuffix || part.merged || usedNodeIds.has(newId)) {
        const slug = slugify(point.title, 28) || `pt_${pIdx + 1}`;
        newId = `t${tIdx + 1}_p${pIdx + 1}_${slug}`;
        let suffix = 2;
        while (usedNodeIds.has(newId)) {
          const tail = `_${suffix}`;
          newId = `${newId.slice(0, 64 - tail.length)}${tail}`;
          suffix += 1;
        }
      }
      usedNodeIds.add(newId);
      idMap.set(point.id, newId);
      nodeIds.push(newId);
      finalNodes.push({ ...point, id: newId });
    });

    const firstPage = part.points[0]?.pageNumber ?? part.topic.page;
    const question =
      part.topic.fromBook && !part.merged
        ? part.topic.question
        : askingTopic({ title, question: part.topic.question }, part.points, opts.language);

    finalTopics.push({
      id: topicId,
      title,
      question,
      fromBook: part.topic.fromBook && !part.merged,
      page: firstPage,
      nodeIds,
    });
  });

  const keptIds = new Set(finalNodes.map((n) => n.id));
  const topicOfNode = new Map<string, string>();
  for (const t of finalTopics) for (const id of t.nodeIds) topicOfNode.set(id, t.id);

  const seenEdges = new Set<string>();
  const finalEdges: ConceptEdge[] = [];
  for (const edge of chapter.edges) {
    const from = idMap.get(edge.from) ?? edge.from;
    const to = idMap.get(edge.to) ?? edge.to;
    if (from === to || !keptIds.has(from) || !keptIds.has(to)) continue;
    if (topicOfNode.get(from) !== topicOfNode.get(to)) continue;
    const key = `${from}\0${to}`;
    if (seenEdges.has(key)) continue;
    seenEdges.add(key);
    finalEdges.push({ from, to, relation: edge.relation });
  }

  return { topics: finalTopics, nodes: finalNodes, edges: finalEdges };
}
