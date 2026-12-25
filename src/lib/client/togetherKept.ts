import { CITADEL_ID, MAX_PEOPLE, SECRET } from "@/lib/citadel/types";
import {
  MAX_HIGHLIGHTS, MAX_NOTE, MAX_NOTES, MAX_QUOTE,
  type Highlight, type Marks, type MarksChange, type PageNote,
} from "@/lib/together/types";

export const HIGHLIGHTS_KEY = "limn:highlights:";
export const OPENED_KEY = "limn:opened:";
const SHARED_KEY = "limn:together:";
const CITADEL_KEY = "limn:citadel:";

const MAX_OPENED = 400;
const MAX_ID = 80;
const MAX_OFFSET = 1_000_000;
const MAX_QUEUE = MAX_HIGHLIGHTS + MAX_NOTES + 100;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/;
const AT_RE = /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,119}$/;

/** In-memory fallback for keys whose last write localStorage refused. */
const memory = new Map<string, string>();

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function readRaw(key: string): string | null {
  if (memory.has(key)) return memory.get(key) ?? null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(key: string, raw: string | null): void {
  try {
    if (raw === null) localStorage.removeItem(key);
    else localStorage.setItem(key, raw);
    memory.delete(key);
  } catch {
    if (raw === null) memory.delete(key);
    else memory.set(key, raw);
  }
}

function parseRaw(key: string): unknown {
  const raw = readRaw(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export function checkHighlight(value: unknown): Highlight | null {
  if (!isObject(value)) return null;
  const { id, cell, start, end, quote } = value;
  if (typeof id !== "string" || typeof cell !== "string" || typeof quote !== "string") return null;
  const cleanId = id.trim();
  const cleanCell = cell.trim();
  const cleanQuote = quote.trim();
  if (!ID_RE.test(cleanId) || !ID_RE.test(cleanCell)) return null;
  if (typeof start !== "number" || typeof end !== "number") return null;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= end || end > MAX_OFFSET) return null;
  if (cleanQuote.length === 0 || cleanQuote.length > MAX_QUOTE) return null;
  return { id: cleanId, cell: cleanCell, start, end, quote: cleanQuote };
}

/** Pure check for stored highlights: valid shape, start < end, length caps, unique ids, at most MAX_HIGHLIGHTS. */
export function checkHighlights(value: unknown): Highlight[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: Highlight[] = [];
  for (const item of value) {
    if (out.length >= MAX_HIGHLIGHTS) break;
    const mark = checkHighlight(item);
    if (!mark || seen.has(mark.id)) continue;
    seen.add(mark.id);
    out.push(mark);
  }
  return out;
}

function checkNote(value: unknown): PageNote | null {
  if (!isObject(value)) return null;
  const { id, at, line, text, tint, to } = value;
  if (typeof id !== "string" || typeof at !== "string" || typeof line !== "string" || typeof text !== "string") return null;
  if (typeof tint !== "number" || !Number.isInteger(tint) || tint < 0 || tint >= MAX_PEOPLE) return null;
  if (to !== null && (typeof to !== "string" || !ID_RE.test(to.trim()))) return null;
  const cleanId = id.trim();
  const cleanAt = at.trim();
  const cleanText = text.trim();
  if (!ID_RE.test(cleanId) || !AT_RE.test(cleanAt) || cleanAt.includes("..")) return null;
  if (cleanText.length === 0 || cleanText.length > MAX_NOTE || line.length > MAX_QUOTE) return null;
  return { id: cleanId, at: cleanAt, line: line.trim(), text: cleanText, tint, to: to === null ? null : to.trim() };
}

function checkNotes(value: unknown): PageNote[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: PageNote[] = [];
  for (const item of value) {
    if (out.length >= MAX_NOTES) break;
    const note = checkNote(item);
    if (!note || seen.has(note.id)) continue;
    seen.add(note.id);
    out.push(note);
  }
  return out;
}

function isLooseHighlight(value: unknown): value is Highlight {
  if (!isObject(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.cell === "string" &&
    typeof value.start === "number" &&
    typeof value.end === "number" &&
    typeof value.quote === "string"
  );
}

function isLooseNote(value: unknown): value is PageNote {
  if (!isObject(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.at === "string" &&
    typeof value.line === "string" &&
    typeof value.text === "string" &&
    typeof value.tint === "number" &&
    (value.to === null || typeof value.to === "string")
  );
}

function checkQueue(value: unknown): MarksChange[] {
  if (!Array.isArray(value)) return [];
  const out: MarksChange[] = [];
  for (const item of value) {
    if (out.length >= MAX_QUEUE) break;
    if (!isObject(item)) continue;
    if (isObject(item.put)) {
      if (isLooseHighlight(item.put.highlight)) {
        const h = item.put.highlight;
        out.push({ put: { highlight: { id: h.id, cell: h.cell, start: h.start, end: h.end, quote: h.quote } } });
      } else if (isLooseNote(item.put.note)) {
        const n = item.put.note;
        out.push({ put: { note: { id: n.id, at: n.at, line: n.line, text: n.text, tint: n.tint, to: n.to } } });
      }
    } else if (isObject(item.drop)) {
      if (typeof item.drop.highlight === "string") out.push({ drop: { highlight: item.drop.highlight } });
      else if (typeof item.drop.note === "string") out.push({ drop: { note: item.drop.note } });
    }
  }
  return out;
}

export function readAloneHighlights(bookId: string): Highlight[] {
  return checkHighlights(parseRaw(HIGHLIGHTS_KEY + bookId));
}

export function writeAloneHighlights(bookId: string, marks: Highlight[]): void {
  const checked = checkHighlights(marks);
  writeRaw(HIGHLIGHTS_KEY + bookId, checked.length > 0 ? JSON.stringify(checked) : null);
}

function checkOpened(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const id = item.trim();
    if (!id || id.length > MAX_ID || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out.length > MAX_OPENED ? out.slice(-MAX_OPENED) : out;
}

export function readOpened(citadelId: string): string[] {
  return checkOpened(parseRaw(OPENED_KEY + citadelId));
}

export function writeOpened(citadelId: string, ids: string[]): string[] {
  const next = checkOpened(ids);
  writeRaw(OPENED_KEY + citadelId, next.length > 0 ? JSON.stringify(next) : null);
  return next;
}

export interface KeptTogether {
  me: Marks;
  key: string | null;
  queue: MarksChange[];
}

export function readTogetherKept(citadelId: string): KeptTogether {
  const parsed = parseRaw(SHARED_KEY + citadelId);
  if (!isObject(parsed)) return { me: { highlights: [], notes: [] }, key: null, queue: [] };
  const meRaw = isObject(parsed.me) ? parsed.me : {};
  const key = typeof parsed.key === "string" && parsed.key.length > 0 ? parsed.key : null;
  return {
    me: { highlights: checkHighlights(meRaw.highlights), notes: checkNotes(meRaw.notes) },
    key,
    queue: checkQueue(parsed.queue),
  };
}

export function saveTogetherKept(citadelId: string, data: KeptTogether): void {
  const empty =
    data.me.highlights.length === 0 &&
    data.me.notes.length === 0 &&
    data.queue.length === 0 &&
    data.key === null;
  writeRaw(SHARED_KEY + citadelId, empty ? null : JSON.stringify(data));
}

export function dropTogetherKept(citadelId: string): void {
  writeRaw(SHARED_KEY + citadelId, null);
}

export function combineHighlights(alone: Highlight[], sharedList: Highlight[]): Highlight[] {
  if (sharedList.length === 0) return alone;
  if (alone.length === 0) return sharedList;
  const sharedIds = new Set(sharedList.map((h) => h.id));
  return [...alone.filter((h) => !sharedIds.has(h.id)), ...sharedList];
}

/** Keeps confirmed and queued shared highlights in this browser before leaving a link. */
export function keepTogetherHighlights(bookId: string, citadelId: string): void {
  const kept = readTogetherKept(citadelId);
  const sharedHighlights = kept.queue.reduce(applyMarksChange, kept.me).highlights;
  if (sharedHighlights.length > 0) {
    const alone = readAloneHighlights(bookId);
    writeAloneHighlights(bookId, combineHighlights(alone, sharedHighlights));
  }
  dropTogetherKept(citadelId);
}

/** Reads only the shared link credentials for a book, without needing its Plan. */
export function readSharedLink(bookId: string): { id: string; secret: string } | null {
  const parsed = parseRaw(CITADEL_KEY + bookId);
  if (!isObject(parsed) || !isObject(parsed.shared)) return null;
  const { id, secret } = parsed.shared;
  if (typeof id !== "string" || typeof secret !== "string") return null;
  return CITADEL_ID.test(id) && SECRET.test(secret) ? { id, secret } : null;
}

/** Applies one MarksChange to a local Marks copy, including cascading local replies when a note is dropped. */
export function applyMarksChange(marks: Marks, change: MarksChange): Marks {
  if ("put" in change) {
    if ("highlight" in change.put) {
      const next = change.put.highlight;
      const exists = marks.highlights.some((h) => h.id === next.id);
      const highlights = exists
        ? marks.highlights.map((h) => (h.id === next.id ? next : h))
        : marks.highlights.length < MAX_HIGHLIGHTS
          ? [...marks.highlights, next]
          : marks.highlights;
      return { ...marks, highlights };
    }
    const next = change.put.note;
    const exists = marks.notes.some((n) => n.id === next.id);
    const notes = exists
      ? marks.notes.map((n) => (n.id === next.id ? next : n))
      : marks.notes.length < MAX_NOTES
        ? [...marks.notes, next]
        : marks.notes;
    return { ...marks, notes };
  }
  if ("highlight" in change.drop) {
    const dropId = change.drop.highlight;
    return { ...marks, highlights: marks.highlights.filter((h) => h.id !== dropId) };
  }
  const dropId = change.drop.note;
  const dropped = new Set<string>([dropId]);
  let notes = marks.notes;
  let removed = true;
  while (removed) {
    removed = false;
    notes = notes.filter((n) => {
      if (dropped.has(n.id) || (n.to !== null && dropped.has(n.to))) {
        if (!dropped.has(n.id)) removed = true;
        dropped.add(n.id);
        return false;
      }
      return true;
    });
  }
  return { ...marks, notes };
}

interface AtPos {
  cell: number[];
  sent: number;
}

function parseAtPos(at: string): AtPos | null {
  const match = /^(\d+(?:-\d+)*)\/(\d+)$/.exec(at);
  if (!match) return null;
  return { cell: match[1].split("-").map(Number), sent: Number(match[2]) };
}

function comparePos(a: AtPos, b: AtPos): number {
  const len = Math.min(a.cell.length, b.cell.length);
  for (let i = 0; i < len; i += 1) {
    if (a.cell[i] !== b.cell[i]) return a.cell[i] - b.cell[i];
  }
  if (a.cell.length !== b.cell.length) return a.cell.length - b.cell.length;
  return a.sent - b.sent;
}

/** Picks the first sentence in book order when keys follow pageLayout's numeric format, else arrival order. */
export function firstNoteAt(notes: { at: string }[]): string | null {
  if (notes.length === 0) return null;
  const parsed = notes.map((n, index) => ({ at: n.at, pos: parseAtPos(n.at), index }));
  if (parsed.every((item) => item.pos === null)) return notes[0].at;
  parsed.sort((a, b) => {
    if (a.pos && b.pos) return comparePos(a.pos, b.pos) || a.index - b.index;
    if (a.pos) return -1;
    if (b.pos) return 1;
    return a.index - b.index;
  });
  return parsed[0].at;
}
