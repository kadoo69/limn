/** Where the reader has put a note: how far its corner lies from the start of its line, in shares of the page's width. So it stays right on another screen and in larger print. */
export interface Place { x: number; y: number }

const KEY = "limn:places";
const MANY = 300;
/** Between a note and the edge of the window. */
export const CLEAR = 8;
/** A note that would hang over the edge by more than this share of itself goes back to its own place. */
const OVER = 0.4;

export function checkPlaces(kept: unknown): Record<string, Place> {
  if (typeof kept !== "object" || kept === null || Array.isArray(kept)) return {};
  const good = Object.entries(kept as Record<string, Partial<Place> | null>).filter((one): one is [string, Place] => Number.isFinite(one[1]?.x) && Number.isFinite(one[1]?.y) && Math.abs(one[1]!.x!) < 3 && Math.abs(one[1]!.y!) < 3);
  return Object.fromEntries(good.slice(-MANY).map(([id, { x, y }]) => [id, { x, y }]));
}

let places: Record<string, Place> | null = null;

export function placesNow(): Record<string, Place> {
  if (places) return places;
  try {
    places = checkPlaces(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    places = {};
  }
  return places;
}

/** null: back to its own place. */
export function putNote(id: string, place: Place | null) {
  const others = Object.entries(placesNow()).filter(([one]) => one !== id);
  places = Object.fromEntries(place ? [...others, [id, place]] : others);
  try {
    localStorage.setItem(KEY, JSON.stringify(places));
  } catch {
    // Storage is blocked or full. The note then lies there for this visit.
  }
}

export interface Box { left: number; top: number; width: number }

/** The place of a note on a page: page and line as they lie in the document, across: how wide the window is. Null when it does not fit there. */
export function restsAt(place: Place, page: Box, line: number, note: number, across: number): { left: number; top: number } | null {
  const left = page.left + place.x * page.width;
  const inside = Math.min(across - CLEAR - note, Math.max(CLEAR, left));
  if (Math.abs(inside - left) > note * OVER) return null;
  return { left: Math.round(inside), top: Math.round(line + place.y * page.width) };
}
