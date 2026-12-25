import type { Lang } from "@/lib/types";

/** The places that can be shown. A story has its own, because nothing is asked there. */
export type Spot = "home" | "book" | "page" | "story" | "storyPage" | "together" | "palace";

export interface Asked {
  spot: Spot;
  lang: "en" | "hi";
  /** The control it was asked for with. The keyboard goes back there. */
  from: HTMLElement | null;
  /** The reader is on the way to this address, and it begins once they are there. */
  path: string | null;
  /** Every asking is its own, also when the last look around is still on its way out. */
  turn: number;
}

const listeners = new Set<() => void>();
let asked: Asked | null = null;
let turn = 0;

/** What the reader has asked to be shown, or null. Nothing but a press ever sets it. */
export const askedStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  get: () => asked,
  getOnServer: () => null,
};

function set(next: Asked | null) {
  asked = next;
  listeners.forEach((tell) => tell());
}

export function showAround(spot: Spot, lang: Lang | string = "en", from: HTMLElement | null = null, path: string | null = null) {
  set({ spot, lang: lang === "hi" ? "hi" : "en", from, path, turn: ++turn });
}
/** Ends that one look around, and never one that was asked for since. */
export const stopShowing = (which: Asked) => void (asked === which && set(null));
