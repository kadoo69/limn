import { frontMatterOf, joinPages } from "@/lib/flow";
import { topicsOf } from "@/lib/graph/topics";
import { shapeParts } from "@/lib/parts";
import { MAX_QUOTE, type Highlight } from "@/lib/together/types";
import type { BookGraph } from "@/lib/types";
import { groundGraph } from "@/lib/verify/grounding";
import { coverLines } from "./chapter";
import { forgetLast, keepLast, readLast, type LastRead } from "./lastRead";
import { plain } from "./pageLayout";
import { isJunkAuthor, isJunkTitle, titleAndAuthorFromPage } from "./pdf/guess";
import { keepPlace, readPlace } from "./place";
import { keepStop, readStop, type Stop } from "./readOn";
import { partsOf, type Part } from "./sittings";
import { keepStickies, MOST, TINTS, type Sticky } from "./stickies";
import { readBook, replaceBook } from "./storage";
import { readAloneHighlights, writeAloneHighlights } from "./togetherKept";

const GENERIC_CHAPTER = /^(?:section|sec\.?|part|chapter|ch\.?)\s+[\d\u0966-\u096Fivxlcdm]+$/iu;
const NOTES_KEY = "limn:notes:";
const PLACE_KEY = "deepread:place:";

export interface ReadingMarks {
  stop: Stop | null;
  place: string | null;
  lastRead: LastRead | null;
  highlights: Highlight[];
  notes: Sticky[];
}

interface IndexedSentence {
  at: string;
  partId: string;
  page: number;
  text: string;
  norm: string;
}

interface IndexedCell {
  key: string;
  partId: string;
  page: number;
  text: string;
}

const flat = (text: string) => text.replace(/\s+/g, " ").trim();

/** Normalizes text for matching sentences across rejoined line or page breaks. */
function normMatch(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/([\p{L}\p{M}])[-\u2010\u00AD]\s+([\p{L}\p{M}])/gu, "$1$2")
    .replace(/([\p{L}\p{M}])[-\u2010\u00AD]$/u, "$1")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

function indexParts(parts: Part[]): {
  sentences: IndexedSentence[];
  byAt: Map<string, IndexedSentence>;
  cells: IndexedCell[];
  byCell: Map<string, IndexedCell>;
} {
  const sentences: IndexedSentence[] = [];
  const byAt = new Map<string, IndexedSentence>();
  const cells: IndexedCell[] = [];
  const byCell = new Map<string, IndexedCell>();

  for (const part of parts) {
    for (const block of part.blocks) {
      for (const cell of block.rows.flat()) {
        const indexedCell: IndexedCell = {
          key: cell.key,
          partId: part.topic.id,
          page: block.page,
          text: cell.sentences.join(""),
        };
        cells.push(indexedCell);
        byCell.set(cell.key, indexedCell);

        cell.sentences.forEach((raw, idx) => {
          const text = flat(raw);
          if (!text) return;
          const entry: IndexedSentence = {
            at: `${cell.key}/${idx}`,
            partId: part.topic.id,
            page: block.page,
            text,
            norm: normMatch(text),
          };
          sentences.push(entry);
          byAt.set(entry.at, entry);
        });
      }
    }
  }

  return { sentences, byAt, cells, byCell };
}

function nearestByPage<T extends { page: number }>(candidates: T[], preferredPage?: number): T | null {
  if (candidates.length === 0) return null;
  if (preferredPage === undefined || candidates.length === 1) return candidates[0];
  let best = candidates[0];
  let bestDist = Math.abs(best.page - preferredPage);
  for (let i = 1; i < candidates.length; i += 1) {
    const dist = Math.abs(candidates[i].page - preferredPage);
    if (dist < bestDist) {
      best = candidates[i];
      bestDist = dist;
    }
  }
  return best;
}

function findSentence(
  afterSentences: IndexedSentence[],
  rawLine: string,
  preferredPage?: number,
): IndexedSentence | null {
  const line = flat(rawLine);
  if (!line) return null;

  const exact = afterSentences.filter((s) => s.text === line);
  if (exact.length > 0) return nearestByPage(exact, preferredPage);

  const norm = normMatch(line);
  if (!norm) return null;

  const normHits = afterSentences.filter((s) => s.norm === norm);
  if (normHits.length > 0) return nearestByPage(normHits, preferredPage);

  // A sentence previously cut at a page break is now a substring of the rejoined sentence.
  if (norm.length >= 10) {
    const containing = afterSentences.filter((s) => s.norm.includes(norm));
    if (containing.length > 0) {
      containing.sort((a, b) => {
        const da = preferredPage === undefined ? 0 : Math.abs(a.page - preferredPage);
        const db = preferredPage === undefined ? 0 : Math.abs(b.page - preferredPage);
        if (da !== db) return da - db;
        return a.norm.length - b.norm.length;
      });
      return containing[0];
    }

    const contained = afterSentences.filter(
      (s) => s.norm.length >= 10 && norm.includes(s.norm) && s.norm.length >= norm.length * 0.45,
    );
    if (contained.length > 0) {
      contained.sort((a, b) => {
        const da = preferredPage === undefined ? 0 : Math.abs(a.page - preferredPage);
        const db = preferredPage === undefined ? 0 : Math.abs(b.page - preferredPage);
        if (da !== db) return da - db;
        return b.norm.length - a.norm.length;
      });
      return contained[0];
    }
  }

  return null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildQuoteRegex(quote: string): RegExp | null {
  const tokens = quote.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;
  let pattern = "";
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    const hasBreakHyphen = /[\p{L}\p{M}][-\u2010\u00AD]$/u.test(tok) && !tok.endsWith("--");
    if (hasBreakHyphen && i < tokens.length - 1) {
      pattern += `${escapeRegExp(tok.slice(0, -1))}[-\\u2010\\u00AD]?\\s*`;
    } else if (hasBreakHyphen) {
      pattern += `${escapeRegExp(tok.slice(0, -1))}(?:[-\\u2010\\u00AD][\\p{L}\\p{M}]+|[\\p{L}\\p{M}]+|[-\\u2010\\u00AD])`;
    } else {
      pattern += escapeRegExp(tok);
      if (i < tokens.length - 1) pattern += "\\s+";
    }
  }
  return new RegExp(pattern, "u");
}

function remapHighlight(
  highlight: Highlight,
  afterCells: IndexedCell[],
  beforeCell?: IndexedCell,
): Highlight | null {
  const quote = highlight.quote.trim();
  if (!quote) return null;

  const exactHits: { cell: IndexedCell; start: number; end: number; quote: string }[] = [];
  for (const cell of afterCells) {
    let at = cell.text.indexOf(quote);
    if (at < 0) continue;
    let bestAt = at;
    if (beforeCell) {
      let bestDelta = Math.abs(at - highlight.start);
      while ((at = cell.text.indexOf(quote, at + 1)) >= 0) {
        const delta = Math.abs(at - highlight.start);
        if (delta < bestDelta) {
          bestDelta = delta;
          bestAt = at;
        }
      }
    }
    exactHits.push({ cell, start: bestAt, end: bestAt + quote.length, quote });
  }
  if (exactHits.length > 0) {
    const picked = nearestByPage(
      exactHits.map((h) => ({ ...h, page: h.cell.page })),
      beforeCell?.page,
    );
    if (picked) {
      return { ...highlight, cell: picked.cell.key, start: picked.start, end: picked.end, quote: picked.quote };
    }
  }

  const regex = buildQuoteRegex(quote);
  if (!regex) return null;
  const looseHits: { cell: IndexedCell; page: number; start: number; end: number; quote: string }[] = [];
  for (const cell of afterCells) {
    const match = regex.exec(cell.text);
    if (!match || match[0].length === 0 || match[0].length > MAX_QUOTE) continue;
    looseHits.push({
      cell,
      page: cell.page,
      start: match.index,
      end: match.index + match[0].length,
      quote: match[0],
    });
  }
  const picked = nearestByPage(looseHits, beforeCell?.page);
  if (!picked) return null;
  return { ...highlight, cell: picked.cell.key, start: picked.start, end: picked.end, quote: picked.quote };
}

/**
 * Remaps reader places, highlights, and notes onto matching sentences after a book is remade.
 * Marks whose sentences no longer exist (such as stripped running heads) are dropped cleanly.
 */
export function remapReadingMarks(
  before: BookGraph,
  after: BookGraph,
  marks: ReadingMarks,
): ReadingMarks {
  const beforeParts = partsOf(before);
  const afterParts = partsOf(after);
  const oldIndex = indexParts(beforeParts);
  const newIndex = indexParts(afterParts);

  let stop: Stop | null = null;
  if (marks.stop) {
    const prev = oldIndex.byAt.get(marks.stop.sentence);
    const hit = prev
      ? findSentence(newIndex.sentences, prev.text, prev.page)
      : newIndex.byAt.get(marks.stop.sentence) ?? null;
    if (hit) {
      stop = {
        part: marks.stop.part === null ? null : hit.partId,
        sentence: hit.at,
      };
    }
  }

  let place: string | null = null;
  if (marks.place) {
    if (afterParts.some((p) => p.topic.id === marks.place)) {
      place = marks.place;
    } else if (stop?.part) {
      place = stop.part;
    } else {
      const prevPart = beforeParts.find((p) => p.topic.id === marks.place);
      if (prevPart) {
        for (const block of prevPart.blocks) {
          if (block.kind === "heading") continue;
          for (const cell of block.rows.flat()) {
            for (const sentence of cell.sentences) {
              const hit = findSentence(newIndex.sentences, sentence, block.page);
              if (hit) {
                place = hit.partId;
                break;
              }
            }
            if (place) break;
          }
          if (place) break;
        }
      }
    }
  }

  let lastRead: LastRead | null = marks.lastRead;
  if (marks.lastRead && marks.lastRead.bookId === before.id) {
    if (stop) {
      const hit = newIndex.byAt.get(stop.sentence);
      if (hit) {
        lastRead = {
          ...marks.lastRead,
          title: after.title,
          author: after.author ?? "",
          line: hit.text,
          page: hit.page,
        };
      }
    } else {
      const cleanLine = marks.lastRead.line.replace(/\s*…$/, "").trim();
      const hit = findSentence(newIndex.sentences, cleanLine, marks.lastRead.page);
      lastRead = hit
        ? {
            ...marks.lastRead,
            title: after.title,
            author: after.author ?? "",
            line: hit.text,
            page: hit.page,
          }
        : null;
    }
  }

  const highlights: Highlight[] = [];
  for (const h of marks.highlights) {
    const mapped = remapHighlight(h, newIndex.cells, oldIndex.byCell.get(h.cell));
    if (mapped) highlights.push(mapped);
  }

  const notes: Sticky[] = [];
  const seenNoteIds = new Set<string>();
  for (const sticky of marks.notes) {
    if (seenNoteIds.has(sticky.id)) continue;
    const prev = oldIndex.byAt.get(sticky.at);
    const hit = findSentence(newIndex.sentences, sticky.line || prev?.text || "", prev?.page);
    if (!hit) continue;
    seenNoteIds.add(sticky.id);
    notes.push({
      ...sticky,
      at: hit.at,
      line: hit.text,
    });
  }

  return { stop, place, lastRead, highlights, notes };
}

function parseStop(raw: unknown): Stop | null {
  if (!raw || typeof raw !== "object") return null;
  const { part, sentence } = raw as Partial<Stop>;
  if (typeof sentence !== "string") return null;
  if (part !== null && typeof part !== "string") return null;
  return { part, sentence };
}

function readRawStickies(bookId: string): Sticky[] {
  try {
    const raw = JSON.parse(localStorage.getItem(NOTES_KEY + bookId) ?? "null") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((item): Sticky[] => {
      const { id, at, line, text, tint } = (item ?? {}) as Partial<Sticky>;
      if (typeof id !== "string" || typeof at !== "string" || typeof line !== "string" || typeof text !== "string") {
        return [];
      }
      const cleanText = text.trim().slice(0, MOST);
      if (!cleanText) return [];
      return [{ id, at, line, text: cleanText, tint: typeof tint === "number" && TINTS[tint] ? tint : 0 }];
    });
  } catch {
    return [];
  }
}

/**
 * Runs the current joining and parting rules over a book's kept pages without resending the document.
 * When stored in this browser, replaces the book and keeps places, highlights, and notes on their sentences.
 */
export function remake(book: BookGraph): BookGraph {
  const joined = joinPages(book.pages);
  const pages = joined.length > 0 ? joined : book.pages;

  const pageMeta = titleAndAuthorFromPage(pages[0]);
  const title = isJunkTitle(book.title) && pageMeta.title ? pageMeta.title : book.title;
  const existingAuthor = book.author && !isJunkAuthor(book.author) ? book.author : "";
  const author = existingAuthor || pageMeta.author || undefined;

  const front = frontMatterOf(pages[0], title);
  const chapterRepeatsOrGeneric =
    !book.chapter.trim() ||
    plain(book.chapter) === plain(book.title) ||
    GENERIC_CHAPTER.test(book.chapter.trim());
  const chapter = front.subtitle && chapterRepeatsOrGeneric ? front.subtitle : book.chapter;

  const grounded = groundGraph({ nodes: book.nodes, edges: book.edges }, pages);
  let nodes = book.nodes;
  let edges = book.edges;
  let topics = book.topics;

  if (grounded.nodes.length > 0) {
    const seedTopics = topicsOf({ ...book, pages, nodes: grounded.nodes, edges: grounded.edges });
    const shaped = shapeParts(
      { topics: seedTopics, nodes: grounded.nodes, edges: grounded.edges },
      pages,
      { bookTitle: title, language: book.language },
    );
    nodes = shaped.nodes;
    edges = shaped.edges;
    topics = shaped.topics;
  }

  const next: BookGraph = {
    ...book,
    title,
    chapter,
    pages,
    nodes,
    edges,
    ...(topics ? { topics } : {}),
  };
  if (author) next.author = author;
  else delete next.author;

  if (typeof localStorage !== "undefined") {
    const rawStop = parseStop(readStop(book.id));
    const rawPlace = readPlace(book.id);
    const rawLast = readLast();
    const rawHighlights = readAloneHighlights(book.id);
    const rawNotes = readRawStickies(book.id);

    const hasMarks =
      rawStop !== null ||
      rawPlace !== null ||
      rawLast?.bookId === book.id ||
      rawHighlights.length > 0 ||
      rawNotes.length > 0;

    if (hasMarks) {
      const remapped = remapReadingMarks(book, next, {
        stop: rawStop,
        place: rawPlace,
        lastRead: rawLast?.bookId === book.id ? rawLast : null,
        highlights: rawHighlights,
        notes: rawNotes,
      });
      if (rawStop !== null) keepStop(book.id, remapped.stop);
      if (rawPlace !== null) {
        if (remapped.place) keepPlace(book.id, remapped.place);
        else {
          try {
            localStorage.removeItem(PLACE_KEY + book.id);
          } catch {
            // Storage is blocked.
          }
        }
      }
      if (rawLast?.bookId === book.id) {
        if (remapped.lastRead) keepLast(remapped.lastRead);
        else forgetLast(book.id);
      }
      if (rawHighlights.length > 0) writeAloneHighlights(book.id, remapped.highlights);
      if (rawNotes.length > 0) keepStickies(book.id, remapped.notes);
    }

    if (readBook(book.id)) {
      replaceBook(next, coverLines(pages));
    }
  }

  return next;
}
