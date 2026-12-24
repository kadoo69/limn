import { decodeState } from "@/lib/export/markdown";
import { readBook, readSession, readShelf } from "@/lib/client/storage";
import type { BookGraph, SessionState } from "@/lib/types";

export interface Unfinished { book: BookGraph; begun: boolean }

const COUNTS = 2;

/** True while some part of the chapter still has a point left to explain. */
function open(book: BookGraph, session: SessionState): boolean {
  return book.nodes.some((n) => (session.beliefs[n.id]?.level ?? 0) < COUNTS);
}

/** The chapter to offer someone who has been here before: their own newest one, then a sample they had begun. */
export function findUnfinished(samples: BookGraph[]): Unfinished | null {
  const own = readShelf().flatMap(({ id }) => readBook(id) ?? []);
  const seen = [...own, ...samples].flatMap((book) => {
    const kept = readSession(book.id);
    const session = kept ? decodeState(kept, book) : null;
    return session && session.turn > 0 ? [{ book, session, mine: own.includes(book) }] : [];
  });
  const begun = seen.filter(({ book, session }) => open(book, session)).sort((a, b) => Number(b.mine) - Number(a.mine) || b.session.turn - a.session.turn)[0];
  if (begun) return { book: begun.book, begun: true };
  const unread = own[0];
  return unread && !seen.some(({ book }) => book.id === unread.id) ? { book: unread, begun: false } : null;
}
