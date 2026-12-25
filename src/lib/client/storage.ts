import type { BookGraph } from "@/lib/types";
import { dropCitadel } from "./citadelKept";
import { styleOf, STYLES } from "./city/design";
import { forgetLast } from "./lastRead";

const BOOK = "deepread:book:";
const SESSION = "deepread:session:";
const SHELF = "deepread:shelf";

export interface ShelfEntry {
  id: string;
  title: string;
  ideas: number;
  questions?: number;
  /** The drawing on its cover, from coverLines. Missing on chapters added before covers were drawn. */
  cover?: number[][];
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function put(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function drop(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage is blocked, so there was nothing kept to drop.
  }
}

function parse<T>(raw: string | null): T | null {
  try {
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** The look of a building comes from the id of its book, so the id is chosen to give one that the books added lately do not have. */
function freshId(): string {
  const taken = readShelf().slice(0, STYLES.length - 1).map(({ id }) => styleOf(id));
  const ids = Array.from({ length: 40 }, (_, i) => `own-${(Date.now() + i).toString(36)}`);
  return ids.find((id) => !taken.includes(styleOf(id))) ?? ids[0];
}

/** Added chapters stay in this browser. Returns the book under its local id, or null if storage is full. */
export function keepBook(book: BookGraph, cover?: number[][]): BookGraph | null {
  const own = { ...book, id: freshId() };
  if (!put(BOOK + own.id, JSON.stringify(own))) return null;
  const entry: ShelfEntry = { id: own.id, title: own.title, ideas: own.nodes.length, questions: own.topics?.length ?? 0, ...(cover ? { cover } : {}) };
  if (put(SHELF, JSON.stringify([entry, ...readShelf()]))) {
    shelfChanged();
    return own;
  }
  drop(BOOK + own.id);
  return null;
}

/** Keeps a brought book received from a friend's link under its server id, without duplicating shelf entries. */
export function keepSharedBook(book: BookGraph, cover?: number[][]): BookGraph | null {
  if (!put(BOOK + book.id, JSON.stringify(book))) return null;
  const entry: ShelfEntry = { id: book.id, title: book.title, ideas: book.nodes.length, questions: book.topics?.length ?? 0, ...(cover ? { cover } : {}) };
  const others = readShelf().filter((e) => e.id !== book.id);
  if (put(SHELF, JSON.stringify([entry, ...others]))) {
    shelfChanged();
    return book;
  }
  drop(BOOK + book.id);
  return null;
}

/** The objects and stairs of an added chapter. tries: how often asking for them has failed. */
export interface KeptFurnishing { tries: number; done?: unknown }
const FURNISHING = "limn:furnishing:";
export const readFurnishing = (id: string) => parse<KeptFurnishing>(read(FURNISHING + id));
export const keepFurnishing = (id: string, value: KeptFurnishing) => void put(FURNISHING + id, JSON.stringify(value));
export const dropFurnishing = (id: string) => drop(FURNISHING + id);

/** Takes an added chapter, and what was said about it, out of this browser. */
export function dropBook(id: string) {
  drop(BOOK + id);
  drop(SESSION + id);
  drop(`limn:notes:${id}`);
  drop(`limn:guesses:${id}`);
  drop(`limn:words:${id}`);
  drop(`limn:known:${id}`);
  drop(`limn:belief:${id}`);
  drop(`limn:stop:${id}`);
  drop(`limn:highlights:${id}`);
  drop(`deepread:place:${id}`);
  drop(`deepread:again:${id}`);
  forgetLast(id);
  dropFurnishing(id);
  dropCitadel(id);
  put(SHELF, JSON.stringify(readShelf().filter((entry) => entry.id !== id)));
  shelfChanged();
}

export function readShelf(): ShelfEntry[] {
  return parse<ShelfEntry[]>(read(SHELF)) ?? [];
}

const NOTHING: ShelfEntry[] = [];
let shelf: { raw: string | null; entries: ShelfEntry[] } = { raw: null, entries: NOTHING };
const shelfListeners = new Set<() => void>();
const shelfChanged = () => shelfListeners.forEach((tell) => tell());

/** The shelf as a store React can watch. The list keeps its identity until something on it changes. */
export const shelfStore = {
  subscribe(listener: () => void) {
    shelfListeners.add(listener);
    window.addEventListener("storage", listener);
    return () => {
      shelfListeners.delete(listener);
      window.removeEventListener("storage", listener);
    };
  },
  get(): ShelfEntry[] {
    const raw = read(SHELF);
    if (raw !== shelf.raw) shelf = { raw, entries: parse<ShelfEntry[]>(raw) ?? NOTHING };
    return shelf.entries;
  },
  none: (): ShelfEntry[] => NOTHING,
};

export function readBook(id: string): BookGraph | null {
  return parse<BookGraph>(read(BOOK + id));
}

export function keepSession(bookId: string, encoded: string) {
  put(SESSION + bookId, encoded);
}

export function readSession(bookId: string): string | null {
  return read(SESSION + bookId);
}

export function dropSession(bookId: string) {
  drop(SESSION + bookId);
}

// ---- A chapter still being read. Its cut pages are too big for localStorage, so they wait in IndexedDB.

const TAB = "deepread:adding";
const DRAFTS = "drafts";
const DAY_MS = 24 * 60 * 60 * 1000;

interface Draft<T> { id: string; at: number; value: T }

function drafts(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("deepread", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(DRAFTS, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

let draftQueue: Promise<unknown> = Promise.resolve();

function inOrder<R>(work: () => Promise<R>): Promise<R> {
  const next = draftQueue.then(work, work);
  draftQueue = next.catch(() => {});
  return next;
}

function runDrafts<R>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => () => R): Promise<R | null> {
  return inOrder(async () => {
    try {
      const db = await drafts();
      try {
        return await new Promise<R>((resolve, reject) => {
          const tx = db.transaction(DRAFTS, mode);
          const read = work(tx.objectStore(DRAFTS));
          tx.oncomplete = () => resolve(read());
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
    } catch {
      return null; // Private windows can refuse IndexedDB. The work goes on, it just cannot survive a reload.
    }
  });
}

/** Keeps unfinished work for this tab, so a reload does not lose pages that were already read. */
export async function keepDraft<T>(id: string, value: T, main = true) {
  try {
    if (main) sessionStorage.setItem(TAB, id);
  } catch {
    return;
  }
  await runDrafts("readwrite", (store) => {
    store.put({ id, at: Date.now(), value } satisfies Draft<T>);
    return () => undefined;
  });
}

/** Stores each cut part blob once under its own key so progress saves never rewrite megabytes of PDF data. */
export async function keepDraftParts(id: string, parts: { id: string; file: Blob }[]) {
  if (parts.length === 0) return;
  try {
    sessionStorage.getItem(TAB);
  } catch {
    return;
  }
  await runDrafts("readwrite", (store) => {
    const at = Date.now();
    for (const part of parts) store.put({ id: `${id}:part:${part.id}`, at, value: part.file } satisfies Draft<Blob>);
    return () => undefined;
  });
}

export async function dropDraftPart(id: string, partId: string) {
  await runDrafts("readwrite", (store) => {
    store.delete(`${id}:part:${partId}`);
    return () => undefined;
  });
}

/** This tab's unfinished work, with the pictures of its pages if they were saved in time. */
export async function readDraft<T, F>(): Promise<{ id: string; value: T; faces: F | null } | null> {
  let id: string | null = null;
  try {
    id = sessionStorage.getItem(TAB);
  } catch {
    // Handled below: no id means no draft.
  }
  if (!id) return null;
  const foundId = id;
  return runDrafts("readonly", (store) => {
    const main = store.get(foundId) as IDBRequest<Draft<T> | undefined>;
    const faces = store.get(`${foundId}:faces`) as IDBRequest<Draft<F> | undefined>;
    return () => (main.result ? { id: foundId, value: main.result.value, faces: faces.result?.value ?? null } : null);
  });
}

/** Reads stored part blobs for a draft. Empty for older drafts that kept blobs inline on each part. */
export async function readDraftParts(id: string): Promise<Map<string, Blob>> {
  const prefix = `${id}:part:`;
  const found = await runDrafts("readonly", (store) => {
    const req = store.getAll(IDBKeyRange.bound(prefix, `${prefix}\uffff`)) as IDBRequest<Draft<Blob>[]>;
    return () => req.result ?? [];
  });
  const parts = new Map<string, Blob>();
  for (const item of found ?? []) {
    if (item.value instanceof Blob) parts.set(item.id.slice(prefix.length), item.value);
  }
  return parts;
}

/** Drops this tab's draft, and any left behind by tabs that were closed more than a day ago. */
export async function dropDraft(id: string) {
  try {
    if (sessionStorage.getItem(TAB) === id) sessionStorage.removeItem(TAB);
  } catch {
    // Nothing was kept.
  }
  await runDrafts("readwrite", (store) => {
    store.delete(id);
    store.delete(IDBKeyRange.bound(`${id}:`, `${id}:\uffff`));
    const all = store.getAll() as IDBRequest<Draft<unknown>[]>;
    all.onsuccess = () => {
      const cutoff = Date.now() - DAY_MS;
      for (const old of all.result ?? []) if (old.at < cutoff) store.delete(old.id);
    };
    return () => undefined;
  });
}
