import { planOf } from "@/lib/citadel/plan";
import { nameProblem, fillRoom, recallRoom, sceneOf, tidy, walkOf } from "@/lib/citadel/rooms";
import { MAX_SHARED_BOOK_BYTES, type Friend, type Invitation, type Plan, type Room, type Rooms, type SceneCitadel, type SharedBook, type Step } from "@/lib/citadel/types";
import type { BookGraph } from "@/lib/types";
import { coverLines } from "./chapter";
import { calls, explain } from "./citadelCalls";
import { changeCount, isSafe, NOTHING, readKept, watchKept, writeKept, type Kept } from "./citadelKept";
import { goSolo, isGone, makeSync, settle, type Trouble } from "./citadelSync";
import { keepSharedBook, readBook } from "./storage";

export interface CitadelState {
  /** What the drawing shows. */
  scene: SceneCitadel;
  /** The filled rooms in walking order, and which of them are due. */
  walk: Step[];
  /** The reader's own objects and words, by idea. */
  rooms: Rooms;
  /** The shared citadel, or null for a reader alone. The link is made from id and bookId (when set). */
  shared: { id: string; name: string; tint: number; bookId?: string } | null;
  /** rooms holds only the ideas this reader has filled too. */
  friends: Friend[];
  /** Something has not reached the friends yet. It is sent when the connection is back. */
  waiting: boolean;
  trouble: Trouble;
  /** False when this browser refuses to keep things, so the reader can be told before they leave the page. */
  safe: boolean;
}

/** Each action that can fail answers with what is wrong, in words for the reader, or null. */
export interface Citadel {
  subscribe(listener: () => void): () => void;
  get(): CitadelState;
  getOnServer(): CitadelState;
  fill(nodeId: string, room: Room): string | null;
  /** "I had it" is true, "It had gone" is false. */
  recall(nodeId: string, had: boolean): void;
  share(name: string): Promise<string | null>;
  join(id: string, name: string): Promise<string | null>;
  leave(): Promise<string | null>;
}

const LOOK_EVERY_MS = 30_000;

/** The next moment one of the reader's own lamps comes due, when the picture has to be drawn again. */
const nextDue = (kept: Kept, now: number) => Math.min(...Object.values(kept.lamps).map((l) => l.due).filter((due) => due > now));

const newSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");

/** Strips a brought book to only pages, blocks, topics and nodes. No file name and no reader data leave the browser. */
export function stripForShare(book: BookGraph): SharedBook {
  return {
    title: book.title,
    chapter: book.chapter,
    language: book.language,
    pages: book.pages.map(({ page, text, blocks }) => ({ page, text, ...(blocks && blocks.length > 0 ? { blocks } : {}) })),
    ...(book.kind ? { kind: book.kind } : {}),
    ...(book.people ? { people: book.people } : {}),
    ...(book.topics && book.topics.length > 0 ? { topics: book.topics } : {}),
    nodes: book.nodes,
  };
}

function build(plan: Plan): Citadel {
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((listener) => listener());
  let trouble: Trouble = null;
  const sync = makeSync(plan, (next) => {
    if (next === trouble) return;
    trouble = next;
    seen = null;
    tell();
  });

  function stateOf(kept: Kept, now: number): CitadelState {
    const { shared } = kept;
    const friends = shared?.friends ?? [];
    return {
      scene: sceneOf(plan, kept, shared?.tint ?? 0, friends, now),
      walk: walkOf(plan, kept, now),
      rooms: kept.rooms,
      shared: shared && { id: shared.id, name: shared.name, tint: shared.tint, ...(shared.bookId ? { bookId: shared.bookId } : {}) },
      friends,
      waiting: kept.unsent,
      trouble,
      safe: isSafe(plan.bookId),
    };
  }

  let seen: { count: number; until: number; state: CitadelState } | null = null;
  let empty: CitadelState | null = null;

  // ---- Looking for news, only while somebody is watching and the page can be seen.

  let timer: ReturnType<typeof setInterval> | undefined;
  let stop = () => {};
  const look = () => {
    tell(); // A lamp may have come due since the last look.
    if (trouble !== "gone") void sync();
  };
  const onSight = () => {
    clearInterval(timer);
    if (document.visibilityState !== "visible") return;
    look();
    timer = setInterval(look, LOOK_EVERY_MS);
  };
  function start() {
    const unwatch = watchKept(tell);
    document.addEventListener("visibilitychange", onSight);
    window.addEventListener("online", look);
    onSight();
    return () => {
      unwatch();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onSight);
      window.removeEventListener("online", look);
    };
  }

  // ---- Coming in and leaving.

  // Kept between tries: if only the answer was lost, asking again with the same key finds the same person.
  let attempt: { link: string | null; id: string | null; bookId: string; secret: string } | null = null;
  let entering: Promise<string | null> | null = null;
  /** A second press while the first is on its way waits for the same answer. */
  const enterOnce = (link: string | null, name: string) => (entering ??= enter(link, name).finally(() => void (entering = null)));

  async function enter(link: string | null, given: string): Promise<string | null> {
    const kept = readKept(plan);
    const name = tidy(given);
    const problem = nameProblem(name);
    if (problem) return problem;
    if (kept.shared) return kept.shared.id === link ? null : "You are already sharing this book. Leave your friends there first. Everything you made stays with you.";
    // Without a kept key the reader could never come back in, or take their words out again.
    if (!writeKept(plan, kept)) return "This browser is not keeping anything, so a shared palace would be lost when you leave the page.";
    if (attempt?.link !== link) attempt = null;
    attempt ??= { link, id: link, bookId: plan.bookId, secret: newSecret() };
    try {
      if (attempt.id === null) {
        const local = readBook(plan.bookId);
        if (local) {
          const stripped = stripForShare(local);
          if (new TextEncoder().encode(JSON.stringify(stripped)).byteLength > MAX_SHARED_BOOK_BYTES) {
            attempt = null;
            return "This book is too big to share.";
          }
          const made = await calls.makeBook(stripped);
          attempt.id = made.id;
          attempt.bookId = made.bookId ?? plan.bookId;
        } else {
          attempt.id = (await calls.make(plan.bookId)).id;
        }
      }
      const { rooms, lamps } = readKept(plan);
      settle(plan, await calls.join(attempt.id, attempt.secret, { bookId: attempt.bookId, name, rooms, lamps }), attempt.secret);
      attempt = null;
      trouble = null;
      void sync();
      return null;
    } catch (error) {
      if (isGone(error)) attempt = null;
      return explain(error);
    }
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) stop = start();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stop();
      };
    },
    get() {
      const now = Date.now();
      if (!seen || seen.count !== changeCount() || now >= seen.until) {
        const kept = readKept(plan);
        seen = { count: changeCount(), until: nextDue(kept, now), state: stateOf(kept, now) };
      }
      return seen.state;
    },
    getOnServer: () => (empty ??= { ...stateOf(NOTHING, 0), trouble: null, safe: true }),
    fill(nodeId, room) {
      const kept = readKept(plan);
      const next = fillRoom(plan, kept, nodeId, room);
      if (typeof next === "string") return next;
      writeKept(plan, { ...kept, ...next, unsent: kept.shared !== null });
      if (kept.shared) void sync();
      return null;
    },
    recall(nodeId, had) {
      const kept = readKept(plan);
      writeKept(plan, { ...kept, ...recallRoom(kept, nodeId, had, new Date()), unsent: kept.shared !== null });
      if (kept.shared) void sync();
    },
    share: (name) => enterOnce(null, name),
    join: (id, name) => enterOnce(id, name),
    async leave() {
      const { shared } = readKept(plan);
      if (!shared) return null;
      try {
        goSolo(plan, await calls.leave(shared.id, shared.secret));
      } catch (error) {
        // Leaving takes the reader's things off the server, so it is only done once the server says so.
        if (!isGone(error)) return explain(error);
        goSolo(plan, { rooms: {}, lamps: {} });
      }
      trouble = null;
      seen = null;
      tell();
      return null;
    },
  };
}

const open = new Map<string, Citadel>();

/** The one store for a book's citadel. Every component that asks for the same book shares it. */
export function citadelOf(plan: Plan): Citadel {
  const known = open.get(plan.bookId) ?? build(plan);
  open.set(plan.bookId, known);
  return known;
}

/** Who is inside, before joining. A string says what is wrong, in words for the reader. */
export const lookInside = (id: string): Promise<Invitation | string> => calls.look(id).catch(explain);

/**
 * Joins a shared brought book not yet in this browser, fetches it with the member key, keeps it on the friend's
 * shelf under its shared id, and settles the citadel so reading together starts at once.
 */
export async function joinSharedBook(
  id: string,
  bookId: string,
  given: string,
  keptSecret?: { current: string | null },
): Promise<{ book: BookGraph } | string> {
  const name = tidy(given);
  const problem = nameProblem(name);
  if (problem) return problem;
  const secret = keptSecret?.current ?? newSecret();
  if (keptSecret) keptSecret.current = secret;
  try {
    const view = await calls.join(id, secret, { bookId, name, rooms: {}, lamps: {} });
    const fetched = await calls.book(id, secret);
    const saved = keepSharedBook(fetched, coverLines(fetched.pages));
    settle(planOf(fetched), view, secret);
    if (keptSecret) keptSecret.current = null;
    return { book: saved ?? fetched };
  } catch (error) {
    if (isGone(error) && keptSecret) keptSecret.current = null;
    return explain(error);
  }
}
