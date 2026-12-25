import type { PalaceBook } from "@/lib/citadel/book";
import { sceneOf, walkOf } from "@/lib/citadel/rooms";
import type { SceneCitadel } from "@/lib/citadel/types";
import { changeCount, readKept, watchKept } from "./citadelKept";
import { ownPalaceBook } from "./furnish";
import { readBook, readShelf } from "./storage";

/** One building. with: the friends in it, none for a reader alone. tint: the reader's own lamp. due: how many ideas are to be recalled now. */
export interface PalaceEntry { book: PalaceBook; scene: SceneCitadel; with: { name: string; tint: number }[]; tint: number; due: number }

export interface Palace {
  subscribe(listener: () => void): () => void;
  get(): PalaceEntry[];
  getOnServer(): PalaceEntry[];
}

const NONE: PalaceEntry[] = [];
const added = new Map<string, PalaceBook>();

/** Chapters the reader added, oldest first, so a new building stands at the end and moves none of the others. */
function ownBooks(): PalaceBook[] {
  return readShelf().toReversed().flatMap(({ id }) => {
    const known = added.get(id);
    if (known) return [known];
    const book = readBook(id);
    if (!book) return [];
    const own = ownPalaceBook(book);
    added.set(id, own);
    return [own];
  });
}

/**
 * Every book begun in this browser, alone or shared, in the order of the shelf. It reads only what is kept here and
 * asks the server nothing: friends are as they were last seen, and a building catches up when it is opened.
 */
export function palaceOf(shelf: PalaceBook[]): Palace {
  let seen: { count: number; until: number; entries: PalaceEntry[] } | null = null;
  function look(now: number) {
    let until = Infinity;
    const entries = [...shelf, ...ownBooks()].flatMap((book) => {
      const { plan } = book;
      const kept = readKept(plan);
      const { passed, rooms, lamps, shared } = kept;
      if (passed.length === 0 && Object.keys(rooms).length === 0 && !shared) return [];
      for (const { due } of Object.values(lamps)) if (due > now) until = Math.min(until, due);
      const friends = shared?.friends ?? [];
      return [{ book, scene: sceneOf(plan, kept, shared?.tint ?? 0, friends, now), with: friends.map(({ name, tint }) => ({ name, tint })), tint: shared?.tint ?? 0, due: walkOf(plan, kept, now).filter((step) => step.due).length }];
    });
    return { count: changeCount(), until, entries };
  }
  return {
    subscribe(listener) {
      const seenAgain = () => document.visibilityState === "visible" && listener();
      const unwatch = watchKept(listener);
      document.addEventListener("visibilitychange", seenAgain);
      return () => {
        unwatch();
        document.removeEventListener("visibilitychange", seenAgain);
      };
    },
    get() {
      const now = Date.now();
      if (!seen || seen.count !== changeCount() || now >= seen.until) seen = look(now);
      return seen.entries;
    },
    getOnServer: () => NONE,
  };
}
