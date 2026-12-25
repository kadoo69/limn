import { at } from "@/lib/citadel/rooms";
import type { PalaceEntry } from "@/lib/client/palace";

/** The one thing to do next. walk: say what is burning low. light: put something in a window whose line has been read. read: go on in the book. */
export interface Next { does: "walk" | "light" | "read"; bookId: string; nodeId: string | null; page: number | null; count: number }

type Begun = Pick<PalaceEntry, "book" | "scene" | "tint" | "due">;
export const roomsIn = ({ scene }: Pick<Begun, "scene">) => scene.towers.flatMap((t) => t.rooms);

/** How many windows are lit, out of all there are in these books. A low lamp still burns. */
export function countLit(begun: Begun[]): { lit: number; all: number } {
  const all = begun.flatMap((one) => roomsIn(one).map((r) => r.read || (r.object !== null && r.lamps.some((l) => l.tint === one.tint && l.lit !== "out"))));
  return { lit: all.filter(Boolean).length, all: all.length };
}

/** What is due comes first, then what has been read and has no light yet, then the next page. In a story only the next page is ever next. The book read last goes before the others. */
export function nextStep(begun: Begun[], lastBook: string | null): Next | null {
  const books = begun.toSorted((a, b) => Number(b.book.plan.bookId === lastBook) - Number(a.book.plan.bookId === lastBook));
  const step = (does: Next["does"], { book }: Begun, nodeId: string | null, count = 0): Next =>
    ({ does, bookId: book.plan.bookId, nodeId, page: nodeId === null ? null : (at(book.ideas, nodeId)?.page ?? null), count });
  const low = books.find((one) => one.due > 0);
  if (low) return step("walk", low, null, low.due);
  for (const one of books) {
    const empty = roomsIn(one).find((r) => r.open && r.object === null && !r.read);
    if (empty) return step("light", one, empty.nodeId);
  }
  for (const one of books) {
    const shut = roomsIn(one).find((r) => !r.open);
    if (shut) return step("read", one, shut.nodeId);
  }
  // There is nothing to say back in a story, so a walk goes through a book of ideas.
  const kept = books.find((one) => one.book.plan.kind !== "story");
  return kept ? step("walk", kept, null, roomsIn(kept).length) : null;
}

/** An author as people say it: by the last name. */
export const surname = (author: string) => author.split(",")[0].trim().split(/\s+/).at(-1) ?? "";
