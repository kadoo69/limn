import type { Highlight } from "@/lib/together/types";
import type { Part } from "./sittings";

/** Where one sentence is in the book. nth counts every sentence from the first. */
export interface Spot { part: string; page: number; nth: number }

/** Every sentence of the book by its place, "<cell key>/<sentence index>". */
export function spotsOf(parts: Part[]): Map<string, Spot> {
  const out = new Map<string, Spot>();
  for (const { topic, blocks } of parts) {
    for (const block of blocks) {
      for (const { key, sentences } of block.rows.flat()) {
        sentences.forEach((_, i) => !out.has(`${key}/${i}`) && out.set(`${key}/${i}`, { part: topic.id, page: block.page, nth: out.size }));
      }
    }
  }
  return out;
}

/** The words of each cell, joined, which is what a highlight counts its characters in. */
export function cellsOf(parts: Part[]): Map<string, string[]> {
  return new Map(parts.flatMap((p) => p.blocks).flatMap((b) => b.rows.flat()).map((c) => [c.key, c.sentences]));
}

/** The sentence of a cell that a character is in. */
export function sentenceAt(sentences: string[], char: number): number {
  let end = 0;
  const at = sentences.findIndex((s) => (end += s.length) > char);
  return at < 0 ? Math.max(0, sentences.length - 1) : at;
}

/** A highlight as it is drawn. name: whose it is, or null for the reader's own. */
export interface Drawn extends Highlight { tint: number; name: string | null; /** A friend made it while the reader was here. */ fresh?: boolean }

/** Some words that lie under the same highlights. first and last: the stroke of the uppermost one begins or ends here. */
export interface Run { start: number; end: number; marks: Drawn[]; first: boolean; last: boolean }

/** Cuts one sentence where a highlight begins or ends. from: where the sentence starts in its cell. The reader's own always lies uppermost. */
export function runsOf(length: number, from: number, marks: Drawn[]): Run[] {
  const over = marks.filter((m) => m.start < from + length && m.end > from).sort((a, b) => Number(a.name !== null) - Number(b.name !== null));
  const cuts = [...new Set([0, length, ...over.flatMap((m) => [m.start - from, m.end - from])])].filter((n) => n >= 0 && n <= length).sort((a, b) => a - b);
  return cuts.slice(0, -1).map((start, i) => {
    const end = cuts[i + 1];
    const here = over.filter((m) => m.start - from <= start && m.end - from >= end);
    return { start, end, marks: here, first: here[0]?.start === from + start, last: here[0]?.end === from + end };
  });
}

/** The words that were swiped over, cell by cell. ends: the first and last character inside their own sentences. */
export function swipe(cells: Map<string, string[]>, picked: { sentence: string; start: number; end: number }[], most: number): Omit<Highlight, "id">[] {
  const out = new Map<string, { start: number; end: number }>();
  for (const { sentence, start, end } of picked) {
    const cut = sentence.lastIndexOf("/");
    const [cell, nth] = [sentence.slice(0, cut), Number(sentence.slice(cut + 1))];
    const from = (cells.get(cell) ?? []).slice(0, nth).join("").length;
    const had = out.get(cell);
    out.set(cell, { start: Math.min(had?.start ?? Infinity, from + start), end: Math.max(had?.end ?? 0, from + end) });
  }
  return [...out].flatMap(([cell, { start, end }]) => {
    const all = (cells.get(cell) ?? []).join("");
    const words = all.slice(start, Math.min(end, start + most));
    const quote = words.trim();
    const first = start + words.length - words.trimStart().length;
    return quote.length > 1 ? [{ cell, start: first, end: first + quote.length, quote }] : [];
  });
}

/** A friend's note that is still folded. */
export interface Folded { id: string; at: string; name: string }

/** What waits further on. name: null when it is from more than one friend. */
export interface Ahead { count: number; name: string | null; page: number; part: string }

/** The folded notes the reader has not come to yet, counted from the sentence they are at. */
export function aheadOf(spots: Map<string, Spot>, folded: Folded[], here: string | null): Ahead | null {
  const now = (here === null ? undefined : spots.get(here)?.nth) ?? -1;
  const next = folded.flatMap((f) => { const spot = spots.get(f.at); return spot && spot.nth > now ? [{ ...f, ...spot }] : []; }).sort((a, b) => a.nth - b.nth);
  if (next.length === 0) return null;
  const [{ page, part, name }] = next;
  return { count: next.length, name: next.every((n) => n.name === name) ? name : null, page, part };
}
