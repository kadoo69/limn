import { useEffect, type RefObject } from "react";

/** Shuts an open slip when the reader presses Escape or goes on somewhere else. */
export function useShut(root: RefObject<HTMLElement | null>, open: boolean, shut: () => void) {
  useEffect(() => {
    if (!open) return;
    const listening = new AbortController();
    const { signal } = listening;
    window.addEventListener("pointerdown", (e) => e.target instanceof Node && !root.current?.contains(e.target) && shut(), { signal });
    window.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      shut();
      root.current?.querySelector<HTMLElement>("[aria-expanded]")?.focus({ preventScroll: true });
    }, { signal });
    return () => listening.abort();
  }, [root, open, shut]);
}
