import type { BookLine } from "@/lib/types";

/** What the reader said they believe, and the line that answered. Kept in this browser, so the last page can ask again. */
export interface Belief { text: string; kind: "against" | "with"; line: BookLine; after?: string }

const KEY = "limn:belief:";

export function keepBelief(belief: Belief) {
  try {
    localStorage.setItem(KEY + belief.line.bookId, JSON.stringify(belief));
  } catch {
    // Private windows may refuse. The page still works without it.
  }
}

export function readBelief(bookId: string): Belief | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY + bookId) ?? "null") as Belief | null;
    return kept && typeof kept.text === "string" && kept.line?.bookId === bookId ? kept : null;
  } catch {
    return null;
  }
}
