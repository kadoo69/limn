import { useEffect, type RefObject } from "react";

/**
 * Marks the text while a hand is moving over it. When the page moves under a hand that rests, the sentence under it would
 * change every few lines, and each change prints that sentence again, which costs the scroll one frame in three.
 */
export function usePointing(text: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = text.current;
    if (!el) return;
    const listening = new AbortController();
    const how = { passive: true, signal: listening.signal };
    let on = false;
    // Written only when it changes.
    const set = (next: boolean) => {
      if (next !== on) el.toggleAttribute("data-pointing", (on = next));
    };
    el.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse" && (e.movementX !== 0 || e.movementY !== 0)) set(true);
    }, how);
    window.addEventListener("scroll", () => set(false), how);
    return () => listening.abort();
  }, [text]);
}
