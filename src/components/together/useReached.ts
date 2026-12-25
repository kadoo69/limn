import { useEffect, useRef, type RefObject } from "react";

/** Long enough at a line to have read it, and not only have scrolled over it. */
const STAYED_MS = 650;
/** Two notes on one line open one after the other. */
const AFTER_MS = 1_500;

/** Tells when the reader has read as far as a line. waiting: what is held back, and the sentence each belongs to. atOnce: it does not take its turn. */
export function useReached(text: RefObject<HTMLElement | null>, waiting: { id: string; at: string; atOnce?: boolean }[], reach: (id: string) => void, on: boolean) {
  const now = useRef({ waiting, reach });
  useEffect(() => {
    now.current = { waiting, reach };
  });
  const key = waiting.map((w) => w.id).join();
  const free = useRef(0);
  useEffect(() => {
    const root = text.current;
    if (!on || !root || !key) return;
    const timers = new Map<Element, number>();
    const watch = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting, boundingClientRect, rootBounds } of entries) {
        clearTimeout(timers.get(target));
        // The end of the line has to be above the lower third of the window, which is where the eye has not got to yet.
        if (!isIntersecting || boundingClientRect.bottom > (rootBounds?.bottom ?? Infinity) + 1) continue;
        const own = now.current.waiting.filter((w) => w.at === (target as HTMLElement).dataset.sentence);
        timers.set(target, window.setTimeout(() => {
          for (const { id, atOnce } of own) {
            if (atOnce) {
              now.current.reach(id);
              continue;
            }
            // This outlives the watch, which starts again when the first of them opens.
            const wait = Math.max(0, free.current - performance.now());
            free.current = performance.now() + wait + AFTER_MS;
            window.setTimeout(() => now.current.reach(id), wait);
          }
        }, own.every((w) => w.atOnce) ? 120 : STAYED_MS));
      }
    }, { rootMargin: "-40px 0px -34% 0px", threshold: [0, 0.25, 0.5, 0.75, 0.9, 1] });
    for (const at of new Set(now.current.waiting.map((w) => w.at))) {
      const el = root.querySelector(`[data-sentence="${at}"]`);
      if (el) watch.observe(el);
    }
    return () => {
      watch.disconnect();
      timers.forEach((id) => clearTimeout(id));
    };
  }, [text, key, on]);
}

/** Tells which sentence is in the middle of the window, without asking on every scroll. */
export function useWhere(text: RefObject<HTMLElement | null>, key: string, moved: (sentence: string) => void) {
  const tell = useRef(moved);
  useEffect(() => {
    tell.current = moved;
  });
  useEffect(() => {
    const over = new Set<HTMLElement>();
    let last = "";
    const watch = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) over[isIntersecting ? "add" : "delete"](target as HTMLElement);
      const [first] = [...over].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      const at = first?.dataset.sentence;
      if (at && at !== last) tell.current((last = at));
    }, { rootMargin: "-44% 0px -52% 0px" });
    for (const el of text.current?.querySelectorAll<HTMLElement>("[data-sentence]") ?? []) watch.observe(el);
    return () => watch.disconnect();
  }, [text, key]);
}
