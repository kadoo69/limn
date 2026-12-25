import type { Together, TogetherState } from "@/lib/client/together";
import type { Highlight } from "@/lib/together/types";
import type { BookGraph } from "@/lib/types";

const KEY = "limn:highlights:";
const EMPTY: TogetherState = { phase: "alone", id: null, me: null, highlights: [], notes: [], mates: [], opened: [] };

function read(bookId: string): Highlight[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY + bookId) ?? "[]");
    return Array.isArray(kept) ? (kept as Highlight[]).filter((h) => typeof h?.id === "string" && typeof h.cell === "string" && h.start < h.end) : [];
  } catch {
    return [];
  }
}

/** A reader alone, with their highlights kept in this browser. It stands in until the shared store behind the same interface is merged. */
export function solo(book: BookGraph): Together {
  const listeners = new Set<() => void>();
  let state = EMPTY;
  const set = (highlights: Highlight[], keep = true) => {
    state = { ...state, highlights };
    try {
      if (keep) localStorage.setItem(KEY + book.id, JSON.stringify(highlights));
    } catch {
      // Storage is blocked or full, so they last for this visit.
    }
    listeners.forEach((tell) => tell());
  };
  const notYet = async () => "Reading together is not ready yet.";
  return {
    subscribe: (changed) => {
      listeners.add(changed);
      return () => void listeners.delete(changed);
    },
    get: () => state,
    getOnServer: () => EMPTY,
    open: () => {
      set(read(book.id), false);
      return () => {};
    },
    start: notYet, join: notYet, leave: async () => null,
    highlight: (mark) => set([...state.highlights.filter((h) => h.id !== mark.id), mark]),
    unhighlight: (id) => set(state.highlights.filter((h) => h.id !== id)),
    putNote: () => {}, dropNote: () => {}, openNote: () => {}, at: () => {},
  };
}
