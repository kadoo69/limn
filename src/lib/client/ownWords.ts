import type { BookGraph, HardWord } from "@/lib/types";
import { api } from "./api";
import type { Part } from "./sittings";
import { readShelf } from "./storage";

const KEY = "limn:words:";
const MAX_PAGES = 16;
const MAX_CHARS = 32_000;
const HTML_RE = /<\/?[a-z][\w:-]*(?:[\s/][^>]*)?>|<!--|<\s*script\b/i;

interface StoredPart {
  words?: HardWord[];
  /** Local date (YYYY-MM-DD) when the last try failed, so it is tried again another day. */
  failed?: string;
}

type StoredBook = Record<string, StoredPart>;

const EMPTY: HardWord[] = [];
const memory = new Map<string, string>();
const cache = new Map<string, { raw: string | null; words: HardWord[] }>();
const listeners = new Set<() => void>();
const asked = new Set<string>();
let liveCheck: Promise<boolean> | null = null;

function notify() {
  listeners.forEach((tell) => tell());
}

function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function readRaw(bookId: string): string | null {
  try {
    return localStorage.getItem(KEY + bookId) ?? memory.get(bookId) ?? null;
  } catch {
    return memory.get(bookId) ?? null;
  }
}

function writeRaw(bookId: string, raw: string | null): void {
  try {
    if (raw === null) localStorage.removeItem(KEY + bookId);
    else localStorage.setItem(KEY + bookId, raw);
    memory.delete(bookId);
  } catch {
    if (raw === null) memory.delete(bookId);
    else memory.set(bookId, raw);
  }
  cache.delete(bookId);
  notify();
}

function isHardWord(value: unknown): value is HardWord {
  if (typeof value !== "object" || value === null) return false;
  const w = value as Partial<HardWord>;
  return (
    typeof w.page === "number" &&
    Number.isInteger(w.page) &&
    w.page >= 1 &&
    typeof w.term === "string" &&
    w.term.length > 0 &&
    typeof w.en === "string" &&
    typeof w.hi === "string" &&
    (w.local === undefined || typeof w.local === "string")
  );
}

function parseBook(raw: string | null): StoredBook {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    const out: StoredBook = {};
    for (const [partId, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof entry !== "object" || entry === null || Array.isArray(entry)) continue;
      const item = entry as { words?: unknown; failed?: unknown };
      const next: StoredPart = {};
      if (Array.isArray(item.words)) next.words = item.words.filter(isHardWord);
      if (typeof item.failed === "string") next.failed = item.failed;
      if (next.words !== undefined || next.failed !== undefined) out[partId] = next;
    }
    return out;
  } catch {
    return {};
  }
}

/** Stable list of hard words stored for one added book, deduplicated across parts. */
export function readOwnWords(bookId: string): HardWord[] {
  const raw = readRaw(bookId);
  const hit = cache.get(bookId);
  if (hit && hit.raw === raw) return hit.words;
  const stored = parseBook(raw);
  const seen = new Set<string>();
  const words: HardWord[] = [];
  for (const part of Object.values(stored)) {
    for (const word of part.words ?? []) {
      const key = word.term.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      words.push(word);
    }
  }
  const result = words.length > 0 ? words : EMPTY;
  cache.set(bookId, { raw, words: result });
  return result;
}

export const noOwnWords = (): HardWord[] => EMPTY;

export function watchOwnWords(listener: () => void): () => void {
  const onStorage = ({ key }: StorageEvent) => {
    if (key === null || key.startsWith(KEY)) {
      cache.clear();
      listener();
    }
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function dropOwnWords(bookId: string): void {
  for (const key of [...asked]) {
    if (key.startsWith(`${bookId}:`)) asked.delete(key);
  }
  writeRaw(bookId, null);
}

/** Builds the part's laid-out text per page so terms returned match placeWords on the page. */
function pagesForPart(part: Part): { page: number; text: string }[] {
  const byPage = new Map<number, string[]>();
  for (const block of part.blocks) {
    const lines = byPage.get(block.page) ?? [];
    byPage.set(block.page, lines);
    for (const cell of block.rows.flat()) {
      const line = cell.sentences.join("").trim();
      if (line && !HTML_RE.test(line)) lines.push(line);
    }
  }
  const pages: { page: number; text: string }[] = [];
  let total = 0;
  for (const [page, lines] of byPage) {
    if (pages.length >= MAX_PAGES) break;
    const joined = lines.join("\n\n");
    const room = MAX_CHARS - total;
    if (room < 20) break;
    const cutAt = joined.lastIndexOf(" ", room);
    const cut = joined.length <= room ? joined : joined.slice(0, cutAt > 0 ? cutAt : room);
    if (!cut.trim()) continue;
    pages.push({ page, text: cut });
    total += cut.length;
  }
  return pages;
}

function isLive(): Promise<boolean> {
  if (!liveCheck) {
    liveCheck = api.health().then(({ live }) => live, () => false).finally(() => {
      liveCheck = null;
    });
  }
  return liveCheck;
}

async function fetchPart(book: BookGraph, part: Part): Promise<void> {
  const partId = part.topic.id;
  const key = `${book.id}:${partId}`;
  const stored = parseBook(readRaw(book.id));
  const before = stored[partId];
  if (asked.has(key) || before?.words !== undefined || before?.failed === today()) return;
  asked.add(key);

  const pages = pagesForPart(part);
  if (pages.length === 0) {
    writeRaw(book.id, JSON.stringify({ ...stored, [partId]: { words: [] } }));
    return;
  }

  try {
    if (!(await isLive())) return;
    const { words } = await api.words({ title: book.title, language: book.language, pages });
    // The chapter was removed from the shelf while the answer was on its way.
    if (!readShelf().some(({ id }) => id === book.id)) {
      dropOwnWords(book.id);
      return;
    }
    const latest = parseBook(readRaw(book.id));
    writeRaw(book.id, JSON.stringify({ ...latest, [partId]: { words } }));
  } catch {
    if (!readShelf().some(({ id }) => id === book.id)) return;
    const latest = parseBook(readRaw(book.id));
    if (latest[partId]?.words === undefined) {
      writeRaw(book.id, JSON.stringify({ ...latest, [partId]: { failed: today() } }));
    }
  }
}

/** Asks in the background for the open part and the next one. Never blocks the page. */
export function requestWordsForPart(book: BookGraph, parts: Part[], openTopicId: string | null): void {
  if (book.sourceType === "sample" || parts.length === 0) return;
  const at = openTopicId === null ? 0 : parts.findIndex((p) => p.topic.id === openTopicId);
  if (at < 0) return;
  const targets = [parts[at], parts[at + 1]].filter((p): p is Part => p !== undefined);
  for (const part of targets) void fetchPart(book, part);
}
