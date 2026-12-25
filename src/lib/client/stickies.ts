import type { BookGraph } from "@/lib/types";
import type { LaidBlock } from "./pageLayout";
import type { Part } from "./sittings";

/** The papers a note can be written on. A note keeps the number of its paper, so the order here never changes. */
export const TINTS = ["cream", "sand", "rust", "umber"] as const;
export type Tint = (typeof TINTS)[number];

/** One note of the reader's own. at: the sentence it is stuck beside, as "<cell key>/<sentence index>". line: that sentence as it was, to know it again by. */
export interface Sticky { id: string; at: string; line: string; text: string; tint: number }

/** What the reader answered on one of the book's notes. said: true for "True". */
export interface KeptGuess { nodeId: string; said: boolean }

/** A sticky with the reader's hand still on it. fresh: it has not been stuck down yet. from: where on the window it came from. */
export interface Pad extends Sticky { fresh: boolean; from: { x: number; y: number } | null }

/** What fits on a small piece of paper. */
export const MOST = 240;
const MANY = 200;
const KEY = "limn:notes:";
const GUESSED = "limn:guesses:";

const flat = (text: string) => text.replace(/\s+/g, " ").trim();

function keep(key: string, list: unknown[]) {
  try {
    if (list.length > 0) localStorage.setItem(key, JSON.stringify(list));
    else localStorage.removeItem(key);
  } catch {
    // Storage is blocked or full. What was written then lasts for this visit.
  }
}

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

export const keepStickies = (bookId: string, notes: Sticky[]) => keep(KEY + bookId, notes);
export const keepGuesses = (bookId: string, guesses: KeptGuess[]) => keep(GUESSED + bookId, guesses);

/** Everything the reader has put in the margins of one book, checked against it. */
export function readMargins(book: BookGraph, parts: Part[]): { notes: Sticky[]; guesses: KeptGuess[] } {
  return { notes: checkStickies(parts, read(KEY + book.id)), guesses: checkGuesses(book, read(GUESSED + book.id)) };
}

export function checkGuesses(book: BookGraph, kept: unknown): KeptGuess[] {
  if (!Array.isArray(kept)) return [];
  const met = new Set<string>();
  return (kept as unknown[]).flatMap((one): KeptGuess[] => {
    const { nodeId, said } = (one ?? {}) as Partial<KeptGuess>;
    if (typeof nodeId !== "string" || typeof said !== "boolean" || met.has(nodeId) || !book.nodes.some((n) => n.id === nodeId)) return [];
    met.add(nodeId);
    return [{ nodeId, said }];
  });
}

/** Every sentence of the chapter by its place, in book order. */
function sentencesIn(parts: Part[]): Map<string, { text: string; page: number }> {
  const out = new Map<string, { text: string; page: number }>();
  for (const block of parts.flatMap((p) => p.blocks)) {
    for (const { key, sentences } of block.rows.flat()) sentences.forEach((s, i) => out.set(`${key}/${i}`, { text: flat(s), page: block.page }));
  }
  return out;
}

/** Checked against the book, because a chapter can change after a note was kept. In book order. */
export function checkStickies(parts: Part[], kept: unknown): Sticky[] {
  if (!Array.isArray(kept)) return [];
  const printed = sentencesIn(parts);
  const order = [...printed.keys()];
  const seen = new Set<string>();
  const good = (kept as unknown[]).slice(0, MANY).flatMap((one): Sticky[] => {
    const { id, at, line, text, tint } = (one ?? {}) as Partial<Sticky>;
    if (typeof id !== "string" || typeof at !== "string" || typeof line !== "string" || typeof text !== "string") return [];
    if (seen.has(id) || !text.trim() || printed.get(at)?.text !== flat(line)) return [];
    seen.add(id);
    return [{ id, at, line, text: text.trim().slice(0, MOST), tint: typeof tint === "number" && TINTS[tint] ? tint : 0 }];
  });
  return good.sort((a, b) => order.indexOf(a.at) - order.indexOf(b.at));
}

/** The page a note is stuck on, and the part that page is in. */
export function placeOfSticky(parts: Part[], { at }: Pick<Sticky, "at">): { part: string; page: number } | null {
  for (const { topic, blocks } of parts) {
    const block = blocks.find((b) => holds(b, at));
    if (block) return { part: topic.id, page: block.page };
  }
  return null;
}

export const holds = (block: LaidBlock, sentence: string): boolean =>
  block.rows.flat().some((c) => c.key === sentence.slice(0, sentence.lastIndexOf("/")));

/** The sentence a chosen quote starts in. A quote can be part of one, or run over several. */
export function sentenceOfQuote(parts: Part[], cell: string, quote: string): { at: string; line: string } | null {
  const own = parts.flatMap((p) => p.blocks).flatMap((b) => b.rows.flat()).find((c) => c.key === cell);
  if (!own) return null;
  const wanted = flat(quote);
  const whole = own.sentences.findIndex((s) => flat(s) !== "" && (flat(s).includes(wanted) || wanted.startsWith(flat(s))));
  const across = own.sentences.findIndex((s) => flat(s) !== "" && wanted.includes(flat(s)));
  const nth = Math.max(0, whole < 0 ? across - (across > 0 ? 1 : 0) : whole);
  return { at: `${cell}/${nth}`, line: flat(own.sentences[nth] ?? "") };
}

/** The first words of a note, for where it lies closed. Never cut inside a word that fits. */
export function opening(text: string, most: number): string {
  const line = text.trim();
  if (line.length <= most) return line;
  const space = line.lastIndexOf(" ", most - 1);
  return `${line.slice(0, space > most / 2 ? space : most - 1).replace(/[\s,.;:!?।]+$/, "")}…`;
}

/** One thing in the margin: where it would like to be, and how tall it is. */
export interface Hung { top: number; height: number }

/**
 * Notes that would lie over each other are pushed down, the lower one always, with the same space between them.
 * taken: what already stands in the margin and does not move. Answers in the order it was asked.
 */
export function pushApart(notes: Hung[], taken: Hung[], space: number): number[] {
  const tops = notes.map((n) => n.top);
  const placed = [...taken];
  for (const i of notes.map((_, n) => n).sort((a, b) => notes[a].top - notes[b].top || a - b)) {
    const { height } = notes[i];
    const over = () => placed.find((p) => tops[i] < p.top + p.height + space && p.top < tops[i] + height + space);
    for (let hit = over(); hit; hit = over()) tops[i] = hit.top + hit.height + space;
    placed.push({ top: tops[i], height });
  }
  return tops;
}
