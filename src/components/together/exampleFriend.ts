import type { Highlight, Mate, PageNote } from "@/lib/together/types";
import type { Lang } from "@/lib/types";

/** Where a note or a highlight goes, in the words of the book. */
interface Written { at: string; text: string; tint: number; to?: string; /** The same note in other languages, so the example needs no connection. */ said?: Partial<Record<Lang, string>> }
interface Swiped { cell: string; quote: string }
interface Friend { name: string; tint: number; notes: Record<string, Written>; swipes: Record<string, Swiped>; /** The sentence they are at, or null for one who is not here. */ at: string | null }

/** Two example friends, the same two who have their lamps in the example city. Nothing they do leaves this browser. */
const FRIENDS: Record<string, Friend[]> = {
  "seneca-shortness-of-life": [
    {
      name: "Mira", tint: 1, at: "2-1/3",
      notes: {
        "example-mira-1": { at: "2-0/0", tint: 0, text: "I read this line twice. Then I put my phone in the other room. Which part of today was yours?" },
        "example-mira-2": {
          at: "2-1/9", tint: 1, text: "माँ भी यही कहती हैं। सबके लिए समय है, बस अपने लिए नहीं।",
          said: { "en-IN": "My mother says the same. There is time for everybody, only never for herself." },
        },
        "example-mira-3": { at: "3-0/8", tint: 0, text: "“Some day” is my favourite lie. What is yours?" },
      },
      swipes: { "example-mira-h1": { cell: "1-1", quote: "Life is long enough, if you know how to use it." }, "example-mira-h2": { cell: "3-0", quote: "How late it is to begin life just when we have to be leaving it!" } },
    },
    {
      name: "Leo", tint: 2, at: null,
      notes: {
        "example-leo-1": { at: "2-0/0", tint: 2, to: "example-mira-1", text: "The ten minutes before anybody else woke up." },
        "example-leo-2": { at: "5-0/4", tint: 2, text: "This one goes on my wall." },
      },
      swipes: { "example-leo-h1": { cell: "2-1", quote: "they are choked by their own good things" }, "example-leo-h2": { cell: "5-0", quote: "live now straightway" } },
    },
  ],
};

export const hasExample = (bookId: string): boolean => bookId in FRIENDS;

/** What they have left in the book. cells: the words of the book, so that every mark is found in them again. */
export function exampleMates(bookId: string, cells: Map<string, string[]>): Mate[] {
  return (FRIENDS[bookId] ?? []).map(({ name, tint, at: line, notes, swipes }) => ({
    key: `example-${name}`, name, tint, place: line === null ? null : { part: null, at: line, writing: null },
    notes: Object.entries(notes).flatMap(([id, { at, text, tint: paper, to }]): PageNote[] => {
      const cut = at.lastIndexOf("/");
      const line = cells.get(at.slice(0, cut))?.[Number(at.slice(cut + 1))]?.trim();
      return line ? [{ id, at, line, text, tint: paper, to: to ?? null }] : [];
    }),
    highlights: Object.entries(swipes).flatMap(([id, { cell, quote }]): Highlight[] => {
      const start = (cells.get(cell) ?? []).join("").indexOf(quote);
      return start < 0 ? [] : [{ id, cell, start, end: start + quote.length, quote }];
    }),
  }));
}

/** An example note in another language, or null when it is not an example. */
export function exampleSaid(id: string, lang: Lang): string | null {
  for (const { notes } of Object.values(FRIENDS).flat()) if (notes[id]?.said?.[lang]) return notes[id].said[lang];
  return null;
}
