import type { Part } from "./sittings";

/** One hard word or short phrase, exactly as it is printed on its page, and what it means there. */
export interface HardWord { page: number; term: string; en: string; hi: string }
/** Where one stands: a run of characters in one cell of the page. */
export interface Placed { word: HardWord; start: number; end: number }

const LETTER = "[\\p{L}\\p{M}]";
const wholeWord = (term: string) => new RegExp(`(?<!${LETTER})${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!${LETTER})`, "u");

/** Finds the first place of every word on its page, by cell. */
export function placeWords(parts: Part[], words: HardWord[]): Map<string, Placed[]> {
  const cells = parts.flatMap((p) => p.blocks).flatMap((b) => b.rows.flat().map((c) => ({ page: b.page, key: c.key, text: c.sentences.join("") })));
  const out = new Map<string, Placed[]>();
  for (const word of words) {
    const whole = wholeWord(word.term);
    for (const { page, key, text } of cells) {
      const start = page === word.page ? text.search(whole) : -1;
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
