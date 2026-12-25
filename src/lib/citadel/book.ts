import type { BookGraph, Lang } from "@/lib/types";
import { planOf } from "./plan";
import type { Plan } from "./types";

/** The author's line of one idea, and the paper object suggested for it, with the reason the example palace gives for it. */
export interface Idea { line: string; page: number | null; object?: string; why?: string }

/** One book as the palace needs it: its place and its lines. The pages of thirteen books are not sent along. */
export interface PalaceBook {
  title: string; author: string; language: Lang; plan: Plan;
  ideas: Record<string, Idea>;
  /** Short whole sentences, exactly as they stand in the book, by the idea they belong to. */
  print: { nodeId: string; line: string }[];
}

/** As much as one page of the open book can hold in large print. */
const MOST = 60;
const LEAST = 16;
const flat = (text: string) => text.replace(/\s+/g, " ").trim();
const BEGINS = /(?:^|\n|[.!?]["”’)]*\s)$/;

function printOf({ pages, nodes }: BookGraph): PalaceBook["print"] {
  // The end of a paragraph is kept, because a sentence may begin after it.
  const text = pages.flatMap((p) => p.text.split(/\n\s*\n/).map(flat)).join("\n");
  return nodes.flatMap(({ id, verbatimPassage }) =>
    (flat(verbatimPassage).match(/[^.!?]+[.!?]+/g) ?? []).map((s) => s.trim()).filter((s) => {
      if (s.length > MOST || s.length < LEAST || !/^[A-Z]/.test(s)) return false;
      const at = text.indexOf(s);
      return at >= 0 && BEGINS.test(text.slice(Math.max(0, at - 4), at));
    }).map((line) => ({ nodeId: id, line })));
}

export function palaceBook(book: BookGraph, joins?: { from: string; to: string }[], objects: Record<string, { object: string; why?: string }> = {}): PalaceBook {
  return {
    title: book.title, author: book.author ?? "", language: book.language, plan: planOf(book, joins),
    ideas: Object.fromEntries(book.nodes.map((n) => [n.id, { line: n.verbatimPassage, page: n.pageNumber, ...(Object.hasOwn(objects, n.id) && { object: objects[n.id].object, why: objects[n.id].why }) }])),
    print: printOf(book),
  };
}
