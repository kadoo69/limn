import { animate } from "motion";
import { useEffect, type RefObject } from "react";
import { springs } from "@/lib/client/springs";

const isStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The glued edge touches first and the rest of the sheet comes down after it. */
function layDown(sheet: HTMLElement, cast: HTMLElement | null) {
  if (isStill()) return void animate(sheet, { opacity: [0, 1] }, { duration: 0.18 });
  animate(sheet, { opacity: [0, 1] }, { duration: 0.16 });
  animate(sheet, { y: [-14, 0], rotateX: [42, 0] }, springs.sheet);
  if (cast) animate(cast, { opacity: [1, 0] }, { duration: 0.5, ease: "easeOut" });
}

/** A thumb pressing the note down. */
export function pressDown(sheet: HTMLElement, cast: HTMLElement | null) {
  if (isStill()) return;
  animate(sheet, { scale: [1.035, 0.972, 1] }, { duration: 0.42, times: [0, 0.42, 1], ease: ["easeIn", "easeOut"] });
  if (cast) animate(cast, { opacity: [1, 0, 0] }, { duration: 0.42, times: [0, 0.42, 1] });
}

/** Lays the note down once, when it first comes into sight and the book is no longer being opened over it. */
export function useSettle(sheet: RefObject<HTMLElement | null>, cast: RefObject<HTMLElement | null>, already: boolean) {
  useEffect(() => {
    const el = sheet.current;
    if (!el || already) return;
    el.style.setProperty("opacity", "0");
    let timer = 0;
    const land = () => {
      const busy = document.documentElement.matches("[data-book-out], [data-book-opening]");
      timer = window.setTimeout(() => (busy ? land() : layDown(el, cast.current)), busy ? 90 : 140);
    };
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      land();
    }, { threshold: 0.4 });
    seen.observe(el);
    return () => {
      clearTimeout(timer);
      seen.disconnect();
      el.style.removeProperty("opacity");
    };
    // Only the first time counts, so a guess made later does not lay it down again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
