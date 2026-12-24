import { decodeState } from "@/lib/export/markdown";
import { readBook, readSession, readShelf } from "@/lib/client/storage";
import type { BookGraph, SessionState } from "@/lib/types";

export interface Unfinished { book: BookGraph; own: boolean; done: number; parts: number; next: string | null; begun: boolean; can: number; words: string | null }

const COUNTS = 2;

/** How far someone has got, and the last thing they explained, in their own words. */
function reached(book: BookGraph, session: SessionState): Omit<Unfinished, "book" | "own" | "begun"> {
  const has = (id: string) => (session.beliefs[id]?.level ?? 0) >= COUNTS;
  const topics = book.topics ?? [];
  const known = book.nodes.filter((n) => has(n.id));
  const latest = known.map((n) => session.beliefs[n.id]).filter((b) => b.evidenceSpan).sort((a, b) => (b.lastCheckedTurn ?? 0) - (a.lastCheckedTurn ?? 0))[0];
  const gained = { can: known.length, words: latest?.evidenceSpan ?? null };
  if (topics.length === 0) return { ...gained, done: known.length, parts: book.nodes.length, next: null };
  const open = topics.filter((t) => !t.nodeIds.every(has));
  // The part they were in, if it still has something left, or else the first one after it that does.
  const at = topics.findIndex((t) => t.id === session.topicId);
  const now = open.find((t) => topics.indexOf(t) >= at) ?? open[0];
  return { ...gained, done: topics.length - open.length, parts: topics.length, next: now?.title ?? null };
}

/** The chapter to put first for someone who has been here before: their own newest one, then a sample they had begun. */
export function findUnfinished(samples: BookGraph[]): Unfinished | null {
  const own = readShelf().flatMap(({ id }) => readBook(id) ?? []);
  const begun = [...own.map((book) => ({ book, own: true })), ...samples.map((book) => ({ book, own: false }))].flatMap(({ book, own: mine }) => {
    const kept = readSession(book.id);
    const session = kept ? decodeState(kept, book) : null;
    return session && session.turn > 0 ? [{ book, own: mine, begun: true, turn: session.turn, ...reached(book, session) }] : [];
  });
  const open = begun.filter((b) => b.done < b.parts).sort((a, b) => Number(b.own) - Number(a.own) || b.turn - a.turn)[0];
  if (open) return open;
  const unread = own[0];
  if (!unread || begun.some((b) => b.book.id === unread.id)) return null;
  const topics = unread.topics ?? [];
  return { book: unread, own: true, begun: false, can: 0, words: null, done: 0, parts: topics.length || unread.nodes.length, next: topics[0]?.title ?? null };
}
