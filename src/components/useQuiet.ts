import { useEffect, useState } from "react";

const REST_MS = 2_400;

/** True while the reader is only reading or talking. Any movement, key or tap makes it false again. */
export function useQuiet(on: boolean): boolean {
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    if (!on) return;
    let timer = 0;
    const wake = () => {
      setQuiet(false);
      clearTimeout(timer);
      timer = window.setTimeout(() => setQuiet(true), REST_MS);
    };
    // A wheel or a finger dragging the page is reading, so it does not count as movement.
    const scrolled = () => window.scrollY > 40 && setQuiet(true);
    const ending = new AbortController();
    const how = { passive: true, signal: ending.signal };
    for (const kind of ["pointermove", "pointerdown", "keydown"]) window.addEventListener(kind, wake, how);
    window.addEventListener("scroll", scrolled, how);
    timer = window.setTimeout(() => setQuiet(true), REST_MS);
    return () => {
      ending.abort();
      clearTimeout(timer);
      setQuiet(false);
    };
  }, [on]);
  return on && quiet;
}
