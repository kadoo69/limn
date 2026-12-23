import { useEffect } from "react";

const STILL_MS = 1_800;

/** While someone answers, everything but the book and the words steps back. Any movement or the Tab key brings it all back. */
export function useQuiet(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    const ending = new AbortController();
    let timer = window.setTimeout(hush, STILL_MS);
    function hush() {
      root.dataset.homeQuiet = "true";
    }
    const wake = () => {
      delete root.dataset.homeQuiet;
      clearTimeout(timer);
      timer = window.setTimeout(hush, STILL_MS);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Tab" || e.key === "Escape") wake();
    };
    for (const type of ["pointermove", "pointerdown", "scroll"]) window.addEventListener(type, wake, { signal: ending.signal, passive: true });
    window.addEventListener("keydown", key, { signal: ending.signal });
    return () => {
      ending.abort();
      clearTimeout(timer);
      delete root.dataset.homeQuiet;
    };
  }, [on]);
}
