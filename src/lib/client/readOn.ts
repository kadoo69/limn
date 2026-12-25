import type { BookGraph, ConceptNode } from "@/lib/types";
import { nodeById } from "./levels";
import { blocksOfNode, type LaidBlock } from "./pageLayout";
import { partOfNode, type Part } from "./sittings";

/** More than this told at once would be a summary, not a way back into the page. */
const TOLD = 2;

/** What a reader who is losing interest is told, and the line the book is opened at instead. */
export interface Skip { missed: string[]; land: string }

/**
 * ahead: the ideas the reader has not come to yet, in book order. here: the part that is open.
 * Only ideas of the open part are told, so a skip never passes over a whole part.
 */
export function planSkip(ahead: { id: string; part: string | null }[], here: string | null): Skip | null {
  if (ahead.length === 0) return null;
  const same = ahead.findIndex((a) => a.part !== here);
  const told = Math.min(TOLD, same < 0 ? ahead.length - 1 : same, ahead.length - 1);
  return { missed: ahead.slice(0, told).map((a) => a.id), land: ahead[told].id };
}

const SHORT = 36;
const LONG = 150;
/** More than four lines on any screen. */
const PEEK = 460;

/** The idea most of the others rest on, or else the first one: in one sentence, what these pages are about. */
export function gistOf(book: BookGraph, ideas: ConceptNode[]): ConceptNode | null {
  const rests = (n: ConceptNode) => book.edges.filter((e) => e.from === n.id).length;
  return ideas.reduce<ConceptNode | null>((most, n) => (most && rests(most) >= rests(n) ? most : n), null);
}

/** One line of a part, exactly as printed and short enough to pull a reader in. Null when the part has none. */
export function pullOf(book: BookGraph, parts: Part[], part: Part): ConceptNode | null {
  const own = book.nodes.filter((n) => partOfNode(book, parts, n.id) === part && n.verbatimPassage.length >= SHORT && n.verbatimPassage.length <= LONG);
  return own.sort((a, b) => a.verbatimPassage.length - b.verbatimPassage.length)[0] ?? null;
}

/** The first paragraph of a part, or as much of it as is seen before the page is turned. */
export function firstLinesOf(part: Part): string {
  const text = openingOf(part)?.sentences.join("").trim() ?? "";
  return text.length <= PEEK ? text : text.slice(0, text.lastIndexOf(" ", PEEK));
}

const openingOf = (part: Part) => part.blocks.find((b) => b.kind !== "heading")?.rows[0][0];

/** The place of the first sentence of a part. */
export const startOf = (part: Part): Stop | null => {
  const cell = openingOf(part);
  return cell ? { part: part.topic.id, sentence: `${cell.key}/0` } : null;
};

/** Where the reader stopped: the part that was open, null for the whole chapter, and the sentence at the top of the window. */
export interface Stop { part: string | null; sentence: string }

/** What a reader who comes back is told: up to two ideas from just before the stop, and the line itself. */
export interface LastTime extends Stop { before: string[]; line: string; page: number }

const STOP = "limn:stop:";

export function keepStop(bookId: string, stop: Stop | null) {
  try {
    if (stop) localStorage.setItem(STOP + bookId, JSON.stringify(stop));
    else localStorage.removeItem(STOP + bookId);
  } catch {
    // Storage is blocked. The book then opens at the part, without the line.
  }
}

export function readStop(bookId: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(STOP + bookId) ?? "null");
  } catch {
    return null;
  }
}

/** Checked against the book, because a chapter can change after the place was kept. */
export function lastTime(book: BookGraph, parts: Part[], kept: unknown): LastTime | null {
  const { part, sentence } = (kept ?? {}) as Partial<Stop>;
  if (typeof sentence !== "string" || (part !== null && typeof part !== "string")) return null;
  if (part !== null && !parts.some((p) => p.topic.id === part)) return null;
  const found = lineAt(parts, sentence);
  if (!found) return null;
  const { blocks, at, nth, line, page } = found;
  const before = passed(book, blocks, at, nth).slice(-TOLD).map((n) => n.id);
  return { part, sentence, before, line, page };
}

/** How many sentences after the stopping place, and before it, are still near it. */
const [AFTER, BEFORE] = [8, 5];

/** The words of one sentence of the page, by the name the page gives it. near: that sentence, those after it and then those before it, in the same part. */
export function lineAt(parts: Part[], sentence: string) {
  const blocks = parts.flatMap((p) => p.blocks);
  const cut = sentence.lastIndexOf("/");
  const [key, nth] = [sentence.slice(0, cut), Number(sentence.slice(cut + 1))];
  const at = blocks.findIndex((b) => b.rows.flat().some((c) => c.key === key));
  const sentences = blocks[at]?.rows.flat().find((c) => c.key === key)?.sentences ?? [];
  const line = sentences[nth]?.trim();
  if (!line) return null;
  const own = parts.find((p) => p.blocks.includes(blocks[at]))?.blocks ?? [];
  const all = own.filter((b) => b.kind === "text" || b === blocks[at]).flatMap((b) => b.rows.flat().flatMap((c) => c.sentences.map((text, i) => ({ text, page: b.page, here: c.key === key && i === nth }))));
  const here = all.findIndex((s) => s.here);
  const near = [...all.slice(here, here + AFTER), ...all.slice(Math.max(0, here - BEFORE), here).reverse()];
  return { blocks, at, nth, line, near, page: blocks[at].page };
}

/** The ideas printed before one sentence, in book order. */
function passed(book: BookGraph, blocks: LaidBlock[], at: number, nth: number): ConceptNode[] {
  const flat = (text: string) => text.replace(/\s+/g, " ").trim();
  return book.nodes
    .flatMap((node) => {
      const place = blocksOfNode(book, blocks, node);
      if (!place || place[1] > at) return [];
      const read = flat(blocks[at].rows.flat().flatMap((c) => c.sentences.slice(0, nth)).join(" "));
      return place[1] < at || read.includes(flat(node.verbatimPassage)) ? [{ node, first: place[0] }] : [];
    })
    .sort((a, b) => a.first - b.first)
    .map(({ node }) => node);
}

export const nodesOf = (book: BookGraph, ids: string[]): ConceptNode[] => ids.flatMap((id) => nodeById(book, id) ?? []);
