import { useEffect, useState } from "react";

const REST_MS = 2_400;
/** Someone who scrolls back this far is looking for something. */
const BACK = 36;
/** Until the first lines have moved, nobody is reading yet. */
const BEGUN = 40;

/** True while the reader is only reading or talking. Any movement, key or tap makes it false again, and so does scrolling back. begun: only once the page has moved. */
export function useQuiet(on: boolean, begun = false): boolean {
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    if (!on) return;
    let timer = 0;
    let now = false;
    let [last, back] = [window.scrollY, 0];
    // React is told only when it changes, never on every scroll.
    const set = (next: boolean) => {
      if (next !== now) setQuiet((now = next));
    };
    const rest = () => (!begun || window.scrollY > BEGUN) && set(true);
    const wake = () => {
      set(false);
      clearTimeout(timer);
      timer = window.setTimeout(rest, REST_MS);
    };
    const scrolled = () => {
      const y = window.scrollY;
      back = y < last ? back + last - y : 0;
      last = y;
      if (back > BACK) return wake();
      // A wheel or a finger moving the page on is reading, so it does not count as movement.
      if (back === 0) rest();
    };
    const ending = new AbortController();
    const how = { passive: true, signal: ending.signal };
    for (const kind of ["pointermove", "pointerdown", "keydown"]) window.addEventListener(kind, wake, how);
    window.addEventListener("scroll", scrolled, how);
    timer = window.setTimeout(rest, REST_MS);
    return () => {
      ending.abort();
      clearTimeout(timer);
      setQuiet(false);
    };
  }, [on, begun]);
  return on && quiet;
}
