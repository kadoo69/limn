import { useEffect, useState } from "react";

const REST_MS = 2_400;
/** Until the first lines have moved, nobody is reading yet. */
const BEGUN = 40;
/** A mouse this close to the upper edge is on its way to the bar. */
const UPPER_EDGE = 84;

/**
 * True while the reader is only reading or talking.
 * reading: the page is a book. Scrolling either way and a mouse over the words are part of reading, so the controls come back only at the upper edge,
 * with a tap, with the Tab key, or at the very top of the page. Otherwise any movement, key or tap brings them back.
 * called: the reader has asked for the controls in the middle of the page.
 */
export function useQuiet(on: boolean, reading = false): { quiet: boolean; called: boolean } {
  const [quiet, setQuiet] = useState(false);
  const [top, setTop] = useState(true);
  useEffect(() => {
    if (!on) return;
    let timer = 0;
    let now = false;
    // React is told only when it changes, never on every scroll.
    const set = (next: boolean) => {
      if (next !== now) setQuiet((now = next));
    };
    const rest = () => (!reading || window.scrollY > BEGUN) && set(true);
    const wake = () => {
      set(false);
      setTop(window.scrollY <= BEGUN);
      clearTimeout(timer);
      timer = window.setTimeout(rest, REST_MS);
    };
    const pointed = (e: PointerEvent) => (!reading || (e.pointerType === "mouse" && e.clientY < UPPER_EDGE)) && wake();
    const pressed = (e: PointerEvent) => (!reading || e.pointerType !== "mouse" || e.clientY < UPPER_EDGE) && wake();
    const typed = (e: KeyboardEvent) => (!reading || e.key === "Tab") && wake();
    // A finger that moves the page has touched it first, and then the page is being read.
    const scrolled = () => (reading && window.scrollY <= BEGUN ? wake() : rest());
    const ending = new AbortController();
    const how = { passive: true, signal: ending.signal };
    window.addEventListener("pointermove", pointed, how);
    window.addEventListener("pointerdown", pressed, how);
    window.addEventListener("keydown", typed, how);
    window.addEventListener("scroll", scrolled, how);
    timer = window.setTimeout(rest, REST_MS);
    return () => {
      ending.abort();
      clearTimeout(timer);
      setQuiet(false);
    };
  }, [on, reading]);
  return { quiet: on && quiet, called: !(on && quiet) && !top };
}
