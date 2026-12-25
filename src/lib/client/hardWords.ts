import type { HardWord, Lang } from "@/lib/types";
import { isFootnoteMark, stripFootnoteMarks } from "@/lib/flow";
import type { Part } from "./sittings";

export type { HardWord };
/** Where one stands: a run of characters in one cell of the page. */
export interface Placed { word: HardWord; start: number; end: number }

/** Picks the meaning in the reader's language, or in the book's own language when it is neither English nor Hindi. */
export function meaningOf(word: HardWord, bookLang: Lang, myLang: Lang): { says: string; lang: string } {
  if (myLang === "hi-IN" && word.hi) return { says: word.hi, lang: "hi" };
  if (myLang === bookLang && word.local) return { says: word.local, lang: bookLang.slice(0, 2) };
  if (myLang === "en-IN" && word.en) return { says: word.en, lang: "en" };
  if (word.local) return { says: word.local, lang: bookLang.slice(0, 2) };
  if (word.en) return { says: word.en, lang: "en" };
  return { says: word.hi, lang: "hi" };
}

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
    if (isFootnoteMark(word.term)) continue;
    const clean = stripFootnoteMarks(word.term).trim();
    if (!clean || isFootnoteMark(clean)) continue;
    const entry = clean === word.term ? word : { ...word, term: clean };
    for (const { key, text } of cells.get(word.page) ?? []) {
      const start = firstPlace(text, entry.term);
      if (start < 0) continue;
      out.set(key, [...(out.get(key) ?? []), { word: entry, start, end: start + entry.term.length }]);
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
