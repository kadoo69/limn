// The one part of the Citadel that the reading page loads, so it imports nothing and does almost nothing.

const KEY = "limn:passed:";
const seen = new Map<string, Set<string>>();
const listeners = new Set<() => void>();

function kept(bookId: string): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(KEY + bookId) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** Ideas whose line has been read, here or in another tab. */
export function passedIn(bookId: string): string[] {
  const all = new Set([...(seen.get(bookId) ?? []), ...kept(bookId)]);
  seen.set(bookId, all);
  return [...all];
}

/** The reader has read this idea's line. Safe to call on every frame: only the first time for a line touches storage. */
export function passLine(bookId: string, nodeId: string) {
  if (seen.get(bookId)?.has(nodeId)) return;
  if (passedIn(bookId).includes(nodeId)) return;
  const all = seen.get(bookId)!.add(nodeId);
  try {
    localStorage.setItem(KEY + bookId, JSON.stringify([...all]));
  } catch {
    // Storage is blocked. The room still opens for as long as this page stays.
  }
  listeners.forEach((tell) => tell());
}

export function watchPassed(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The first of these ideas whose room is open and empty, or null. None is named once one of them has its room, so nobody is asked twice. */
export function roomToFill(bookId: string, nodeIds: string[]): string | null {
  let rooms: unknown = null;
  try {
    rooms = (JSON.parse(localStorage.getItem(`limn:citadel:${bookId}`) ?? "null") as { rooms?: unknown } | null)?.rooms;
  } catch {
    // Nothing kept, or nothing that can be read.
  }
  const filled = typeof rooms === "object" && rooms !== null ? Object.keys(rooms) : [];
  if (nodeIds.some((id) => filled.includes(id))) return null;
  const passed = passedIn(bookId);
  return nodeIds.find((id) => passed.includes(id)) ?? null;
}

/** For a chapter that is taken out of this browser. */
export function forgetPassed(bookId: string) {
  seen.delete(bookId);
  try {
    localStorage.removeItem(KEY + bookId);
  } catch {
    // Storage is blocked, so there was nothing kept to drop.
  }
}
