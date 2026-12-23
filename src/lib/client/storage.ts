import type { BookGraph } from "@/lib/types";

const BOOK = "deepread:book:";
const SESSION = "deepread:session:";
const SHELF = "deepread:shelf";

export interface ShelfEntry { id: string; title: string; ideas: number }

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

function parse<T>(raw: string | null): T | null {
  try {
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Added chapters stay in this browser. Returns the book under its local id, or null if storage is full. */
export function keepBook(book: BookGraph): BookGraph | null {
  const own = { ...book, id: `own-${Date.now().toString(36)}` };
  if (!put(BOOK + own.id, JSON.stringify(own))) return null;
  const entry = { id: own.id, title: own.title, ideas: own.nodes.length };
  put(SHELF, JSON.stringify([entry, ...readShelf()].slice(0, 12)));
  return own;
}

export function readShelf(): ShelfEntry[] {
  return parse<ShelfEntry[]>(read(SHELF)) ?? [];
}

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
  try {
    localStorage.removeItem(SESSION + bookId);
  } catch {
    // Storage is blocked, so there was nothing kept to drop.
  }
}
