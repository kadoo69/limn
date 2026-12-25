import type { BookGraph, BookLine } from "@/lib/types";

/** How a book is bound: its height, and a shorter title where the full one would not fit down its back. */
export interface Binding { tall: number; back?: string; by?: string }

// In the order they stand on the shelf, so a dark cloth is always beside a light one.
const BINDINGS: Record<string, Binding> = {
  "william-james-habit": { tall: 150, back: "Principles of Psychology" },
  "dostoevsky-white-nights": { tall: 137 },
  "adam-smith-division-of-labour": { tall: 147 },
  "emerson-self-reliance": { tall: 140 },
  "wilde-dorian-gray": { tall: 146, back: "Dorian Gray" },
  "seneca-shortness-of-life": { tall: 138 },
  "tagore-nationalism": { tall: 145 },
  "premchand-sahitya-ka-uddeshya": { tall: 139 },
  "thoreau-walden": { tall: 149 },
  "austen-pride-and-prejudice": { tall: 141 },
  "mill-on-liberty": { tall: 140 },
  "marcus-aurelius-meditations": { tall: 148, by: "Marcus Aurelius" },
  "wollstonecraft-rights-of-woman": { tall: 144, back: "Rights of Woman" },
  "fitzgerald-great-gatsby": { tall: 150 },
  "gandhi-hind-swaraj": { tall: 137, back: "Hind Swaraj" },
  "franklin-autobiography": { tall: 149, back: "Autobiography" },
  "shelley-frankenstein": { tall: 143 },
  "bacon-essays": { tall: 142, back: "Essays" },
};
export const PLAIN: Binding = { tall: 141 };
export const bindingOf = (bookId: string): Binding => BINDINGS[bookId] ?? PLAIN;

export const wordsIn = (book: BookGraph) => book.pages.reduce((sum, p) => sum + p.text.split(/\s+/).length, 0);
/** A longer chapter is a thicker book. */
export const thicknessOf = (book: BookGraph) => Math.min(34, Math.max(18, 18 + (wordsIn(book) - 2500) / 100));

const ORDER = Object.keys(BINDINGS);
/** The books in shelf order. One the shelf does not know yet stands at the end. */
export function shelved<T extends { id: string }>(books: T[]): T[] {
  const place = ({ id }: T) => (ORDER.includes(id) ? ORDER.indexOf(id) : ORDER.length);
  return [...books].sort((a, b) => place(a) - place(b));
}

/** What people call a writer in a sentence, where the title page has more names or another script. */
const NAMES: Record<string, string> = {
  "premchand-sahitya-ka-uddeshya": "Premchand", "emerson-self-reliance": "Emerson", "seneca-shortness-of-life": "Seneca", "tagore-nationalism": "Tagore",
  "thoreau-walden": "Thoreau", "wollstonecraft-rights-of-woman": "Wollstonecraft", "mill-on-liberty": "Mill", "gandhi-hind-swaraj": "Gandhi",
  "franklin-autobiography": "Franklin", "bacon-essays": "Bacon",
  "dostoevsky-white-nights": "Dostoevsky",
  "austen-pride-and-prejudice": "Austen",
  "shelley-frankenstein": "Shelley",
  "wilde-dorian-gray": "Wilde",
  "fitzgerald-great-gatsby": "Fitzgerald",
};
export const nameOf = ({ bookId, author, title }: BookLine) => NAMES[bookId] ?? (author || title);
