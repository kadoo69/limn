const AGAIN = "deepread:again:";

interface Kept { day: string; ids: string[] }

const dayOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** "Ask me again tomorrow": a few ideas kept in this browser until the next day. */
export function askTomorrow(bookId: string, ids: string[]): boolean {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  try {
    localStorage.setItem(AGAIN + bookId, JSON.stringify({ day: dayOf(tomorrow), ids } satisfies Kept));
    return true;
  } catch {
    return false;
  }
}

/** The ideas to begin with, once their day has come. */
export function dueToday(bookId: string): string[] {
  try {
    const kept = JSON.parse(localStorage.getItem(AGAIN + bookId) ?? "null") as Kept | null;
    return kept && Array.isArray(kept.ids) && kept.day <= dayOf(new Date()) ? kept.ids : [];
  } catch {
    return [];
  }
}

/** Lets go of one idea and keeps the rest of the promise. */
export function forgetTomorrow(bookId: string, id: string) {
  try {
    const kept = JSON.parse(localStorage.getItem(AGAIN + bookId) ?? "null") as Kept | null;
    const ids = kept && Array.isArray(kept.ids) ? kept.ids.filter((other) => other !== id) : [];
    if (kept && ids.length > 0) localStorage.setItem(AGAIN + bookId, JSON.stringify({ day: kept.day, ids } satisfies Kept));
    else localStorage.removeItem(AGAIN + bookId);
  } catch {
    // Storage is blocked, so there was nothing kept to drop.
  }
}
