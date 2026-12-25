import { frontMatterOf } from "@/lib/flow";
import type { BookGraph, BookPage, ConceptNode, PageBlock, TextRange } from "@/lib/types";
import { sentencesOf } from "./chapter";

/** A run of words the reader can choose from: a paragraph, a heading, a list item or a table cell. */
export interface Cell { key: string; sentences: string[] }
export interface LaidBlock {
  key: string;
  page: number;
  kind: "heading" | "text" | "note" | "list" | "table";
  level: 1 | 2 | 3;
  /** One row of one cell, except in lists (one cell a row) and tables. */
  rows: Cell[][];
  headerRow: boolean;
  start: number;
  end: number;
  words: number;
}

/** "3x Asked in: U-Oct25" and lines like it say something about the notes, and are not part of them. */
const ABOUT_THE_NOTES = /^\s*(?:\d+\s*[x×]\s*)?(?:asked in|frequency|marks)\b/i;
const LONE_NUMBER = /^\s*(?:\d+|[ivx]+|[a-z])[.)]\s*$/i;

const tidy = (text: string) => text.replace(/\s*\n\s*/g, " ").trim();
const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;
/** Case, numbering and marks evened out, to tell when two headings are the same one. */
export const plain = (text: string) =>
  text.toLowerCase().replace(/^\s*\d+[.)]\s*/, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

function sentences(text: string): string[] {
  const out = sentencesOf(tidy(text));
  return out.length > 1 && LONE_NUMBER.test(out[0]) ? [out[0] + out[1], ...out.slice(2)] : out;
}

function paragraphBlocks({ text }: BookPage): PageBlock[] {
  const blocks: PageBlock[] = [];
  for (const match of text.matchAll(/\S[\s\S]*?(?=\n\s*\n|$(?![\s\S]))/g)) {
    blocks.push({ kind: "text", range: [match.index, match.index + match[0].length] });
  }
  return blocks;
}

function layPage(page: BookPage, skip: Set<string>, frontDrop?: Set<number>): LaidBlock[] {
  const blocks = page.blocks && page.blocks.length > 0 ? page.blocks : paragraphBlocks(page);
  const cut = ([start, end]: TextRange) => page.text.slice(start, end);
  const out = blocks.flatMap((block, i): LaidBlock[] => {
    if (frontDrop?.has(i)) return [];
    const key = `${page.page}-${i}`;
    const text = cut(block.range);
    if (!text.trim() || (block.kind === "heading" && skip.has(plain(text)))) return [];
    const base = { key, page: page.page, start: block.range[0], end: block.range[1], words: countWords(text), level: 2 as const, headerRow: false };
    if (block.kind === "heading") return [{ ...base, kind: "heading", level: block.level, rows: [[{ key, sentences: [tidy(text)] }]] }];
    if (block.kind === "note") return [{ ...base, kind: "note", rows: [[{ key, sentences: [tidy(text)] }]] }];
    if (block.kind === "list") {
      return [{ ...base, kind: "list", rows: block.items.map((item, r) => [{ key: `${key}-${r}`, sentences: sentences(cut(item).replace(/^\s*[-•·*]\s+/, "")) }]) }];
    }
    if (block.kind === "table") {
      const rows = block.rows.map((row, r) => row.map((cell, c) => ({ key: `${key}-${r}-${c}`, sentences: [tidy(cut(cell))] })));
      return [{ ...base, kind: "table", headerRow: block.headerRow, rows }];
    }
    const note = ABOUT_THE_NOTES.test(text) && base.words < 24;
    return [{ ...base, kind: note ? "note" : "text", rows: [[{ key, sentences: note ? [tidy(text)] : sentences(text) }]] }];
  });
  if (page.warning) {
    const key = `${page.page}-warning`;
    out.push({
      key,
      page: page.page,
      kind: "note",
      level: 2,
      rows: [[{ key, sentences: [page.warning] }]],
      headerRow: false,
      start: page.text.length,
      end: page.text.length,
      words: 0,
    });
  }
  return out;
}

/** Laid out once for each book, and forgotten with it. */
const laid = new WeakMap<BookGraph, LaidBlock[]>();

/** Every block of the chapter in order. Leading title and front lines stay in pages, not part 1. */
export function layOut(book: BookGraph): LaidBlock[] {
  const before = laid.get(book);
  if (before) return before;
  const skip = new Set([plain(book.title), plain(book.chapter)].filter(Boolean));
  const firstPage = book.pages[0];
  const front = frontMatterOf(firstPage, book.title).frontIndices;
  const frontDrop = new Set<number>();
  if (firstPage && front.size > 0) {
    const raw = firstPage.blocks && firstPage.blocks.length > 0 ? firstPage.blocks : paragraphBlocks(firstPage);
    for (const idx of front) {
      const block = raw[idx];
      if (!block) continue;
      const text = firstPage.text.slice(block.range[0], block.range[1]);
      // Keep the block if any idea is grounded inside it.
      const hasNode = book.nodes.some(
        (n) => (n.pageNumber === null || n.pageNumber === firstPage.page) && text.includes(n.verbatimPassage.trim()),
      );
      if (!hasNode) frontDrop.add(idx);
    }
  }
  const blocks = book.pages.flatMap((page, i) => layPage(page, skip, i === 0 ? frontDrop : undefined));
  laid.set(book, blocks);
  return blocks;
}

/** The byline, without a chapter line that says the title again. */
export function bylineOf(book: BookGraph): string {
  const [title, chapter] = [plain(book.title), plain(book.chapter)];
  const repeats = !chapter || title.includes(chapter) || chapter === title;
  return [repeats ? null : book.chapter, book.author, book.year].filter(Boolean).join(", ");
}

interface Place { page: number; start: number; end: number }
/** Where each idea stands in a book, looked for once. Forgotten with the book. */
const places = new WeakMap<BookGraph, WeakMap<ConceptNode, Place | null>>();

function placeOf(book: BookGraph, node: ConceptNode): Place | null {
  const known = places.get(book) ?? new WeakMap<ConceptNode, Place | null>();
  places.set(book, known);
  const before = known.get(node);
  if (before !== undefined) return before;
  const passage = node.verbatimPassage.trim();
  const printed = passage ? book.pages.find((p) => p.page === node.pageNumber && p.text.includes(passage)) : undefined;
  if (printed) {
    const start = printed.text.indexOf(passage);
    const exact = { page: printed.page, start, end: start + passage.length };
    known.set(node, exact);
    return exact;
  }
  // The passage may be broken over lines differently from the page.
  const loose = new RegExp(passage.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+"));
  // Its own page first. The others only matter when it is not there.
  const own = (p: BookPage) => p.page === node.pageNumber;
  let place: Place | null = null;
  for (const p of [...book.pages.filter(own), ...book.pages.filter((p) => !own(p))]) {
    const at = loose.exec(p.text);
    if (!at) continue;
    place = { page: p.page, start: at.index, end: at.index + at[0].length };
    break;
  }
  known.set(node, place);
  return place;
}

/** Where an idea's passage starts and ends, as blocks. */
export function blocksOfNode(book: BookGraph, blocks: LaidBlock[], node: ConceptNode): [first: number, last: number] | null {
  const place = placeOf(book, node);
  if (!place) return null;
  const inside = blocks.flatMap((b, i) => (b.page === place.page && b.start < place.end && b.end > place.start ? [i] : []));
  return inside.length > 0 ? [inside[0], inside[inside.length - 1]] : null;
}

/** One row of a table, with the heading each value stands under. */
export interface TableRow { name: string; values: { head: string; text: string }[] }

/** The table row a point comes from, when it comes from one. */
export function rowOf(book: BookGraph, node: ConceptNode): TableRow | null {
  const even = (text: string) => text.replace(/\s+/g, " ").trim();
  const wanted = even(node.verbatimPassage);
  for (const page of book.pages) {
    if (node.pageNumber !== null && page.page !== node.pageNumber) continue;
    for (const block of page.blocks ?? []) {
      if (block.kind !== "table") continue;
      const rows = block.rows.map((row) => row.map(([start, end]) => even(page.text.slice(start, end))));
      const heads = block.headerRow ? rows[0] : [];
      const row = rows.slice(block.headerRow ? 1 : 0).find((cells) => cells.join(" ").includes(wanted));
      if (row) return { name: row[0], values: row.slice(1).flatMap((text, i) => (text ? [{ head: heads[i + 1] ?? "", text }] : [])) };
    }
  }
  return null;
}
