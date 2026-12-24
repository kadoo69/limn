import type { BookLine } from "@/lib/types";

/** Every binding is its own size, the way a real shelf is. "wide" is a share of the space a book has. */
export interface Binding { wide: number; tall: number; thick: number }

// In the order they stand on the shelf, so a dark cloth is always beside a light one.
const BINDINGS: Record<string, Binding> = {
  "william-james-habit": { wide: 0.98, tall: 151, thick: 29 },
  "seneca-shortness-of-life": { wide: 0.86, tall: 139, thick: 13 },
  "adam-smith-division-of-labour": { wide: 0.96, tall: 148, thick: 27 },
  "emerson-self-reliance": { wide: 0.87, tall: 142, thick: 14 },
  "tagore-nationalism": { wide: 0.88, tall: 146, thick: 15 },
  "premchand-sahitya-ka-uddeshya": { wide: 0.86, tall: 141, thick: 15 },
  "thoreau-walden": { wide: 0.94, tall: 150, thick: 24 },
  "wollstonecraft-rights-of-woman": { wide: 0.97, tall: 147, thick: 25 },
  "mill-on-liberty": { wide: 0.9, tall: 143, thick: 16 },
  "marcus-aurelius-meditations": { wide: 0.92, tall: 149, thick: 20 },
  "gandhi-hind-swaraj": { wide: 0.84, tall: 140, thick: 12 },
  "franklin-autobiography": { wide: 0.96, tall: 150, thick: 23 },
  "bacon-essays": { wide: 0.9, tall: 144, thick: 18 },
};
export const PLAIN: Binding = { wide: 0.88, tall: 144, thick: 18 };
export const bindingOf = (bookId: string): Binding => BINDINGS[bookId] ?? PLAIN;

const ORDER = Object.keys(BINDINGS);
/** The books in shelf order. One the shelf does not know yet stands at the end. */
export function shelved<T extends { id: string }>(books: T[]): T[] {
  const place = ({ id }: T) => (ORDER.includes(id) ? ORDER.indexOf(id) : ORDER.length);
  return [...books].sort((a, b) => place(a) - place(b));
}

/** Names for an English sentence, where the title page has them in another script. */
const NAMES: Record<string, string> = { "premchand-sahitya-ka-uddeshya": "Premchand" };
export const nameOf = ({ bookId, author, title }: BookLine) => NAMES[bookId] ?? (author || title);
