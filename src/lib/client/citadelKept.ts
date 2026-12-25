import { at, nameProblem, nodeIdsOf, roomProblem } from "@/lib/citadel/rooms";
import { CITADEL_ID, MAX_PEOPLE, SECRET, SHARED_BOOK_ID, type Friend, type Lamp, type Lamps, type Mine, type Plan, type Rooms } from "@/lib/citadel/types";
import { forgetPassed, passedIn, watchPassed } from "./passed";

const KEY = "limn:citadel:";

/**
 * The key to a shared citadel, and the friends as they were last seen, so they are there without a connection.
 * How the two ids meet for a brought book: the owner's copy stays under its local "own-..." id everywhere in this
 * browser (book, places, highlights, notes, palace windows), and bookId holds only the server's "shared-..." id so
 * the invite link points friends to it while every server call after join uses the citadel id and secret alone.
 */
export interface Shared { id: string; secret: string; name: string; tint: number; friends: Friend[]; bookId?: string }
/** What this browser keeps for one book. unsent: something here has not reached the friends yet. */
export interface Kept extends Mine { shared: Shared | null; unsent: boolean }

export const NOTHING: Kept = { passed: [], rooms: {}, lamps: {}, shared: null, unsent: false };

/** Books whose last change storage refused, so the change lives only as long as the page. */
const memory = new Map<string, string>();
const listeners = new Set<() => void>();
let changes = 0;

function changed() {
  changes += 1;
  listeners.forEach((tell) => tell());
}
watchPassed(changed);

const elsewhere = ({ key }: StorageEvent) => {
  if (key === null || key.startsWith(KEY) || key.startsWith("limn:passed:")) changed();
};

/** Goes up with every change, so a page can tell that nothing happened without reading storage again. */
export const changeCount = () => changes;

export function watchKept(listener: () => void): () => void {
  if (listeners.size === 0) {
    window.addEventListener("storage", elsewhere);
    // Another tab may have written while nobody here was listening.
    changes += 1;
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", elsewhere);
  };
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function checkRooms(ids: string[], value: unknown): Rooms {
  if (!isObject(value)) return {};
  return Object.fromEntries(ids.flatMap((id) => {
    const room = at(value, id);
    if (!isObject(room) || typeof room.object !== "string" || typeof room.words !== "string") return [];
    const { object, words } = room as { object: string; words: string };
    return roomProblem({ object, words }) ? [] : [[id, { object, words }]];
  }));
}

function isLamp(value: unknown): value is Lamp {
  return isObject(value) && [1, 3, 7, 21].includes(value.gap as number) && Number.isSafeInteger(value.due) && ["bright", "dim", "out"].includes(value.glow as string);
}

const checkLamps = (ids: string[], value: unknown): Lamps =>
  !isObject(value) ? {} : Object.fromEntries(ids.flatMap((id) => {
    const lamp = at(value, id);
    return isLamp(lamp) ? [[id, { gap: lamp.gap, due: lamp.due, glow: lamp.glow }]] : [];
  }));

const isTint = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < MAX_PEOPLE;
const isName = (value: unknown): value is string => typeof value === "string" && nameProblem(value) === null;

function checkFriend(ids: string[], value: unknown): Friend[] {
  if (!isObject(value) || !isName(value.name) || !isTint(value.tint)) return [];
  const lamps = isObject(value.lamps) ? value.lamps : {};
  const lit = ids.flatMap((id) => {
    const light = at(lamps, id);
    return light === "bright" || light === "dim" ? [[id, light] as const] : [];
  });
  return [{ name: value.name, tint: value.tint, lamps: Object.fromEntries(lit), rooms: checkRooms(ids, value.rooms) }];
}

function checkShared(ids: string[], value: unknown): Shared | null {
  if (!isObject(value) || typeof value.id !== "string" || typeof value.secret !== "string") return null;
  if (!CITADEL_ID.test(value.id) || !SECRET.test(value.secret) || !isName(value.name) || !isTint(value.tint)) return null;
  const friends = Array.isArray(value.friends) ? value.friends.slice(0, MAX_PEOPLE - 1).flatMap((f) => checkFriend(ids, f)) : [];
  const bookId = typeof value.bookId === "string" && SHARED_BOOK_ID.test(value.bookId) ? value.bookId : undefined;
  return { id: value.id, secret: value.secret, name: value.name, tint: value.tint, friends, ...(bookId ? { bookId } : {}) };
}

/** Only what fits the book, always in the book's own order, so equal things are always written the same way. */
export function checkKept(plan: Plan, value: unknown, passed: string[]): Kept {
  const ids = nodeIdsOf(plan);
  const read = ids.filter((id) => passed.includes(id));
  if (!isObject(value)) return { ...NOTHING, passed: read };
  const rooms = checkRooms(ids, value.rooms);
  const shared = checkShared(ids, value.shared);
  return { passed: read, rooms, lamps: checkLamps(Object.keys(rooms), value.lamps), shared, unsent: shared !== null && value.unsent === true };
}

function read(bookId: string): string | null {
  try {
    return memory.get(bookId) ?? localStorage.getItem(KEY + bookId);
  } catch {
    return null;
  }
}

export function readKept(plan: Plan): Kept {
  let value: unknown = null;
  try {
    value = JSON.parse(read(plan.bookId) ?? "null");
  } catch {
    // Not something this app wrote. The rooms start empty.
  }
  return checkKept(plan, value, passedIn(plan.bookId));
}

/** False when storage refused. The change still holds until the page is left. */
export function writeKept(plan: Plan, next: Kept): boolean {
  const { rooms, lamps, shared, unsent } = checkKept(plan, next, next.passed);
  const raw = JSON.stringify({ rooms, lamps, shared, unsent });
  const same = raw === read(plan.bookId);
  try {
    localStorage.setItem(KEY + plan.bookId, raw);
    memory.delete(plan.bookId);
  } catch {
    memory.set(plan.bookId, raw);
  }
  if (!same) changed();
  return isSafe(plan.bookId);
}

/** False while something for this book is only in memory. */
export const isSafe = (bookId: string) => !memory.has(bookId);

/** Takes a citadel out of this browser, for a chapter that is being removed. */
export function dropCitadel(bookId: string) {
  memory.delete(bookId);
  forgetPassed(bookId);
  try {
    localStorage.removeItem(KEY + bookId);
  } catch {
    // Storage is blocked, so there was nothing kept to drop.
  }
  changed();
}
