import type { Highlight, LiveEvent, Mate, PageNote, Place } from "@/lib/together/types";

/** alone: no link. joining: the link is open and the name is not given yet. live: friends see each other. away: the connection dropped and is being tried again. gone: the link is no longer there. */
export type TogetherPhase = "alone" | "joining" | "live" | "away" | "gone";

export interface TogetherState {
  phase: TogetherPhase;
  /** The id in the link. */
  id: string | null;
  me: { key: string; name: string; tint: number } | null;
  highlights: Highlight[];
  notes: PageNote[];
  mates: Mate[];
}

/** One book read with friends at the same time. Alone it keeps the reader's highlights in this browser, so the page uses it either way. */
export interface Together {
  subscribe(changed: () => void): () => void;
  get(): TogetherState;
  getOnServer(): TogetherState;
  /** Opens the live connection if this book already has a link. Returns how to close it. */
  open(): () => void;
  /** Makes a link for this book and comes in. Resolves to words for the reader when it did not work. */
  start(name: string): Promise<string | null>;
  /** Comes in by a friend's link. */
  join(id: string, name: string): Promise<string | null>;
  leave(): Promise<string | null>;
  /** Shown at once here, sent at once to the others, and sent again if the connection was away. */
  highlight(mark: Highlight): void;
  unhighlight(id: string): void;
  putNote(note: PageNote): void;
  dropNote(id: string): void;
  /** Where the reader is. It may be called on every scroll, and is sent only a few times a second. */
  at(place: Place): void;
}

export type { LiveEvent };
