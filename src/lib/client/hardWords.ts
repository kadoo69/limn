import type { Part } from "./sittings";

/** One hard word or short phrase, exactly as it is printed on its page, and what it means there. */
export interface HardWord { page: number; term: string; en: string; hi: string }
/** Where one stands: a run of characters in one cell of the page. */
export interface Placed { word: HardWord; start: number; end: number }

const LETTER = /[\p{L}\p{M}]/u;

/** Where a term first stands as whole words. A plain search, because this runs while the book is being opened. */
function firstPlace(text: string, term: string): number {
  for (let at = text.indexOf(term); at >= 0; at = text.indexOf(term, at + 1)) {
    if (!LETTER.test(text[at - 1] ?? "") && !LETTER.test(text[at + term.length] ?? "")) return at;
  }
  return -1;
}

/** Finds the first place of every word on its page, by cell. */
export function placeWords(parts: Part[], words: HardWord[]): Map<string, Placed[]> {
  const cells = new Map<number, { key: string; text: string }[]>();
  for (const block of parts.flatMap((p) => p.blocks)) {
    const page = cells.get(block.page) ?? [];
    cells.set(block.page, page);
    for (const { key, sentences } of block.rows.flat()) page.push({ key, text: sentences.join("") });
  }
  const out = new Map<string, Placed[]>();
  for (const word of words) {
    for (const { key, text } of cells.get(word.page) ?? []) {
      const start = firstPlace(text, word.term);
      if (start < 0) continue;
      out.set(key, [...(out.get(key) ?? []), { word, start, end: start + word.term.length }]);
      break;
    }
  }
  for (const placed of out.values()) placed.sort((a, b) => a.start - b.start);
  return out;
}

/** A run of one sentence, cut at the hard words in it. from: where the run begins in its cell. */
export function cutAtWords(from: number, to: number, placed: Placed[]): { start: number; end: number; word: HardWord | null }[] {
  const out: { start: number; end: number; word: HardWord | null }[] = [];
  let at = from;
  for (const { word, start, end } of placed) {
    const [a, b] = [Math.max(start, at), Math.min(end, to)];
    if (a >= b) continue;
    if (a > at) out.push({ start: at, end: a, word: null });
    out.push({ start: a, end: b, word });
    at = b;
  }
  if (at < to) out.push({ start: at, end: to, word: null });
  return out;
}
