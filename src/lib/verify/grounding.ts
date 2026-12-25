import type { BookPage, ConceptEdge, ConceptNode } from "../types";
import { parentsOf, topoOrder } from "../graph/dag";
import { extractWordSpans, isCombiningMark, isWordChar } from "./text";

const MIN_PASSAGE_LENGTH = 25;
const FUZZY_OVERLAP_THRESHOLD = 0.92;

const SINGLE_QUOTE_RE = /[\u2018\u2019\u201A\u201B\u2032]/g;
const DOUBLE_QUOTE_RE = /[\u201C\u201D\u201E\u201F\u2033]/g;
/** No combining mark comes before this one. */
const FIRST_MARK = 0x300;
const WHITESPACE_CHAR_RE = /\s/;
const TRAILING_PUNCT_RE = /^[.?!।॥;:,]/;

interface MappedChar {
  ch: string;
  start: number;
  end: number;
}

interface NormalizedMap {
  text: string;
  starts: number[];
  ends: number[];
}

function isHyphenChar(ch: string): boolean {
  return ch === "-" || ch === "\u2010" || ch === "\u00AD";
}

function isHorizontalSpace(ch: string): boolean {
  return ch === " " || ch === "\t";
}

function normalizeWithMap(raw: string): NormalizedMap {
  // Group each base code point with its following combining marks so NFC stays aligned to original indices.
  const stage1: MappedChar[] = [];
  let i = 0;
  while (i < raw.length) {
    const clusterStart = i;
    // Plain letters followed by plain letters are most of an English page, and nothing below changes them but case.
    if (raw.charCodeAt(i) < 0x80 && !(raw.charCodeAt(i + 1) >= FIRST_MARK)) {
      stage1.push({ ch: raw[i].toLowerCase(), start: i, end: i + 1 });
      i += 1;
      continue;
    }
    const firstCp = raw.codePointAt(i);
    if (firstCp === undefined) break;
    i += firstCp > 0xffff ? 2 : 1;

    while (i < raw.length) {
      const nextCp = raw.codePointAt(i);
      if (nextCp === undefined) break;
      const step = nextCp > 0xffff ? 2 : 1;
      const piece = raw.slice(i, i + step);
      if (!isCombiningMark(piece)) break;
      i += step;
    }

    const clusterEnd = i;
    const normCluster = raw
      .slice(clusterStart, clusterEnd)
      .normalize("NFC")
      .replace(SINGLE_QUOTE_RE, "'")
      .replace(DOUBLE_QUOTE_RE, '"')
      .toLowerCase();

    for (let k = 0; k < normCluster.length; k += 1) {
      stage1.push({ ch: normCluster[k], start: clusterStart, end: clusterEnd });
    }
  }

  // Join hyphenated line breaks between word characters.
  const stage2: MappedChar[] = [];
  let idx = 0;
  while (idx < stage1.length) {
    const item = stage1[idx];
    if (isHyphenChar(item.ch) && stage2.length > 0 && isWordChar(stage2[stage2.length - 1].ch)) {
      let j = idx + 1;
      while (j < stage1.length && isHorizontalSpace(stage1[j].ch)) {
        j += 1;
      }
      let sawBreak = false;
      if (j < stage1.length && stage1[j].ch === "\r") {
        sawBreak = true;
        j += 1;
        if (j < stage1.length && stage1[j].ch === "\n") {
          j += 1;
        }
      } else if (j < stage1.length && stage1[j].ch === "\n") {
        sawBreak = true;
        j += 1;
      }
      if (sawBreak) {
        while (j < stage1.length && isHorizontalSpace(stage1[j].ch)) {
          j += 1;
        }
        if (j < stage1.length && isWordChar(stage1[j].ch)) {
          idx = j;
          continue;
        }
      }
    }
    stage2.push(item);
    idx += 1;
  }

  // Collapse whitespace runs to a single space and trim ends.
  const chars: string[] = [];
  const starts: number[] = [];
  const ends: number[] = [];

  let s = 0;
  while (s < stage2.length && WHITESPACE_CHAR_RE.test(stage2[s].ch)) {
    s += 1;
  }
  let e = stage2.length;
  while (e > s && WHITESPACE_CHAR_RE.test(stage2[e - 1].ch)) {
    e -= 1;
  }

  let p = s;
  while (p < e) {
    if (WHITESPACE_CHAR_RE.test(stage2[p].ch)) {
      const runStart = stage2[p].start;
      let runEnd = stage2[p].end;
      while (p < e && WHITESPACE_CHAR_RE.test(stage2[p].ch)) {
        runEnd = stage2[p].end;
        p += 1;
      }
      chars.push(" ");
      starts.push(runStart);
      ends.push(runEnd);
    } else {
      chars.push(stage2[p].ch);
      starts.push(stage2[p].start);
      ends.push(stage2[p].end);
      p += 1;
    }
  }

  return { text: chars.join(""), starts, ends };
}

export function normalizeText(s: string): string {
  return normalizeWithMap(s).text;
}

interface PageToken {
  word: string;
  origStart: number;
  origEnd: number;
}

interface ReadPage {
  text: string;
  norm: NormalizedMap;
  words?: { tokens: PageToken[]; positions: Map<string, number[]> };
}

/** A page is evened out once and then checked for every idea. It is forgotten with the page itself, so nothing passes between readers. */
const readPages = new WeakMap<BookPage, ReadPage>();

function readPage(page: BookPage): ReadPage {
  let read = readPages.get(page);
  if (!read || read.text !== page.text) {
    read = { text: page.text, norm: normalizeWithMap(page.text) };
    readPages.set(page, read);
  }
  return read;
}

function wordsOf(read: ReadPage) {
  if (read.words) return read.words;
  const tokens = tokenizeNormalizedPage(read.norm);
  const positions = new Map<string, number[]>();
  tokens.forEach(({ word }, i) => {
    const list = positions.get(word);
    if (list) list.push(i);
    else positions.set(word, [i]);
  });
  return (read.words = { tokens, positions });
}

function tokenizeNormalizedPage(normPage: NormalizedMap): PageToken[] {
  const spans = extractWordSpans(normPage.text);
  const tokens: PageToken[] = [];
  for (const span of spans) {
    if (span.end <= span.start) continue;
    tokens.push({
      word: span.word,
      origStart: normPage.starts[span.start],
      origEnd: normPage.ends[span.end - 1],
    });
  }
  return tokens;
}

interface FuzzyMatch {
  page: number;
  score: number;
  spanLen: number;
  origStart: number;
  origEnd: number;
  text: string;
}

function findBestFuzzyInPage(
  queryTokens: string[],
  queryTrailingPunct: string,
  page: BookPage
): FuzzyMatch | null {
  const m = queryTokens.length;
  if (m === 0) return null;

  const { tokens: pageTokens, positions } = wordsOf(readPage(page));
  const n = pageTokens.length;
  if (n === 0) return null;

  const minLen = Math.max(1, Math.ceil(FUZZY_OVERLAP_THRESHOLD * m - 1e-9));
  const maxLen = Math.max(m, Math.floor(m / FUZZY_OVERLAP_THRESHOLD + 1e-9));
  if (n < minLen) return null;

  const maxMiss = Math.floor(m * (1 - FUZZY_OVERLAP_THRESHOLD) + 1e-9);
  const candidateStarts = new Set<number>();
  const prefixLimit = Math.min(maxMiss, m - 1);
  for (let qIdx = 0; qIdx <= prefixLimit; qIdx += 1) {
    const hits = positions.get(queryTokens[qIdx]);
    if (!hits) continue;
    for (const pIdx of hits) {
      candidateStarts.add(pIdx);
      if (pIdx >= qIdx) {
        candidateStarts.add(pIdx - qIdx);
      }
    }
  }

  let best: FuzzyMatch | null = null;
  const querySet = new Set(queryTokens);
  const sortedStarts = Array.from(candidateStarts).sort((a, b) => a - b);

  for (const startIdx of sortedStarts) {
    const avail = Math.min(maxLen, n - startIdx);
    if (avail < minLen) continue;

    // LCS cannot exceed how many tokens in this window appear anywhere in the query.
    let windowHits = 0;
    for (let pk = 0; pk < avail; pk += 1) {
      if (querySet.has(pageTokens[startIdx + pk].word)) windowHits += 1;
    }
    if (windowHits < minLen) continue;

    // DP for LCS of queryTokens[0..m-1] against every prefix of pageTokens[startIdx..startIdx+avail-1].
    let prevRow = new Array<number>(avail + 1).fill(0);
    let currRow = new Array<number>(avail + 1).fill(0);

    for (let qi = 1; qi <= m; qi += 1) {
      currRow[0] = 0;
      const qw = queryTokens[qi - 1];
      for (let pk = 1; pk <= avail; pk += 1) {
        if (qw === pageTokens[startIdx + pk - 1].word) {
          currRow[pk] = prevRow[pk - 1] + 1;
        } else {
          currRow[pk] = prevRow[pk] >= currRow[pk - 1] ? prevRow[pk] : currRow[pk - 1];
        }
      }
      const swap = prevRow;
      prevRow = currRow;
      currRow = swap;
    }

    for (let len = minLen; len <= avail; len += 1) {
      const lcs = prevRow[len];
      const score = lcs / Math.max(m, len);
      if (score + 1e-12 < FUZZY_OVERLAP_THRESHOLD) continue;

      const origStart = pageTokens[startIdx].origStart;
      let origEnd = pageTokens[startIdx + len - 1].origEnd;
      if (
        queryTrailingPunct.length > 0 &&
        origEnd < page.text.length &&
        page.text[origEnd] === queryTrailingPunct
      ) {
        origEnd += 1;
      }

      const isBetter =
        best === null ||
        score > best.score + 1e-12 ||
        (Math.abs(score - best.score) <= 1e-12 &&
          (Math.abs(len - m) < Math.abs(best.spanLen - m) ||
            (Math.abs(len - m) === Math.abs(best.spanLen - m) && origStart < best.origStart)));

      if (isBetter) {
        best = {
          page: page.page,
          score,
          spanLen: len,
          origStart,
          origEnd,
          text: page.text.slice(origStart, origEnd),
        };
      }
    }
  }

  return best;
}

export function findPassage(
  passage: string,
  pages: BookPage[]
): { page: number; exact: boolean; text: string } | null {
  const normQuery = normalizeText(passage);
  if (normQuery.length === 0 || pages.length === 0) {
    return null;
  }

  // Pass 1: exact normalized substring match across all pages.
  for (const page of pages) {
    const { norm } = readPage(page);
    const idx = norm.text.indexOf(normQuery);
    if (idx !== -1) {
      const origStart = norm.starts[idx];
      const origEnd = norm.ends[idx + normQuery.length - 1];
      return {
        page: page.page,
        exact: true,
        text: page.text.slice(origStart, origEnd),
      };
    }
  }

  // Pass 2: >= 0.92 ordered token overlap fallback.
  const queryTokens = extractWordSpans(normQuery).map((s) => s.word);
  if (queryTokens.length === 0) {
    return null;
  }

  const trimmedQuery = passage.trim();
  const lastChar = trimmedQuery.length > 0 ? trimmedQuery[trimmedQuery.length - 1] : "";
  const queryTrailingPunct = TRAILING_PUNCT_RE.test(lastChar) ? lastChar : "";

  let bestFuzzy: FuzzyMatch | null = null;
  for (const page of pages) {
    const candidate = findBestFuzzyInPage(queryTokens, queryTrailingPunct, page);
    if (!candidate) continue;
    if (bestFuzzy === null || candidate.score > bestFuzzy.score + 1e-12) {
      bestFuzzy = candidate;
    }
  }

  if (bestFuzzy === null) {
    return null;
  }

  return {
    page: bestFuzzy.page,
    exact: false,
    text: bestFuzzy.text,
  };
}

function edgePriority(relation: ConceptEdge["relation"]): number {
  if (relation === "requires") return 3;
  if (relation === "extends") return 2;
  return 1;
}

interface IndexedEdge {
  edge: ConceptEdge;
  originalIndex: number;
}

function isReachable(
  start: string,
  target: string,
  allowedNodes: Set<string>,
  edges: IndexedEdge[]
): boolean {
  const adj = new Map<string, string[]>();
  for (const { edge } of edges) {
    if (!allowedNodes.has(edge.from) || !allowedNodes.has(edge.to)) continue;
    const list = adj.get(edge.from);
    if (list) {
      list.push(edge.to);
    } else {
      adj.set(edge.from, [edge.to]);
    }
  }

  const visited = new Set<string>([start]);
  const queue: string[] = [start];
  while (queue.length > 0) {
    const curr = queue.shift();
    if (curr === undefined) break;
    const neighbors = adj.get(curr) ?? [];
    for (const next of neighbors) {
      if (next === target) return true;
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return false;
}

function removeCycles(nodes: ConceptNode[], edges: ConceptEdge[]): ConceptEdge[] {
  let working: IndexedEdge[] = edges.map((edge, originalIndex) => ({
    edge: { ...edge },
    originalIndex,
  }));

  while (working.length > 0) {
    const currentEdges = working.map((item) => item.edge);
    const ordered = topoOrder({ nodes, edges: currentEdges });
    if (ordered.length === nodes.length) {
      break;
    }

    const orderedSet = new Set(ordered);
    const unvisited = new Set<string>();
    for (const node of nodes) {
      if (!orderedSet.has(node.id)) {
        unvisited.add(node.id);
      }
    }

    // Only drop edges that actually participate in a directed cycle.
    const cycleEdges = working.filter(
      ({ edge }) =>
        unvisited.has(edge.from) &&
        unvisited.has(edge.to) &&
        isReachable(edge.to, edge.from, unvisited, working)
    );

    const pool =
      cycleEdges.length > 0
        ? cycleEdges
        : working.filter(({ edge }) => unvisited.has(edge.from) && unvisited.has(edge.to));

    if (pool.length === 0) {
      break;
    }

    pool.sort((a, b) => {
      const prioDiff = edgePriority(a.edge.relation) - edgePriority(b.edge.relation);
      if (prioDiff !== 0) return prioDiff;
      return b.originalIndex - a.originalIndex;
    });

    const dropIndex = pool[0].originalIndex;
    working = working.filter((item) => item.originalIndex !== dropIndex);
  }

  return working.map((item) => item.edge);
}

export function groundGraph(
  raw: { nodes: ConceptNode[]; edges: ConceptEdge[] },
  pages: BookPage[]
): { nodes: ConceptNode[]; edges: ConceptEdge[]; dropped: string[] } {
  const dropped: string[] = [];
  const keptNodes: ConceptNode[] = [];
  const keptIds = new Set<string>();

  for (const node of raw.nodes) {
    if (keptIds.has(node.id)) {
      dropped.push(node.id);
      continue;
    }

    const normPassage = normalizeText(node.verbatimPassage);
    if (normPassage.length < MIN_PASSAGE_LENGTH) {
      dropped.push(node.id);
      continue;
    }

    const match = findPassage(node.verbatimPassage, pages);
    if (match === null || normalizeText(match.text).length < MIN_PASSAGE_LENGTH) {
      dropped.push(node.id);
      continue;
    }

    keptIds.add(node.id);
    keptNodes.push({
      ...node,
      questions: { ...node.questions },
      verbatimPassage: match.text,
      pageNumber: match.page,
      grounded: true,
      depth: 0,
    });
  }

  // Keep only edges between surviving distinct nodes, deduplicating identical (from, to) pairs.
  const seenEdges = new Map<string, ConceptEdge>();
  for (const edge of raw.edges) {
    if (edge.from === edge.to) continue;
    if (!keptIds.has(edge.from) || !keptIds.has(edge.to)) continue;
    const key = `${edge.from}\0${edge.to}`;
    const existing = seenEdges.get(key);
    if (!existing || edgePriority(edge.relation) > edgePriority(existing.relation)) {
      seenEdges.set(key, { ...edge });
    }
  }

  const acyclicEdges = removeCycles(keptNodes, Array.from(seenEdges.values()));

  // Compute topological depth: 0 for roots, max(parent.depth + 1) otherwise.
  const order = topoOrder({ nodes: keptNodes, edges: acyclicEdges });
  const depthById = new Map<string, number>();
  const graphView = { nodes: keptNodes, edges: acyclicEdges };

  for (const id of order) {
    const parents = parentsOf(graphView, id);
    if (parents.length === 0) {
      depthById.set(id, 0);
    } else {
      let maxParentDepth = 0;
      for (const parentId of parents) {
        const pd = depthById.get(parentId) ?? 0;
        if (pd > maxParentDepth) {
          maxParentDepth = pd;
        }
      }
      depthById.set(id, maxParentDepth + 1);
    }
  }

  const finalNodes = keptNodes.map((node) => ({
    ...node,
    depth: depthById.get(node.id) ?? 0,
  }));

  return {
    nodes: finalNodes,
    edges: acyclicEdges,
    dropped,
  };
}
