"use client";

import { animate } from "motion";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { springs } from "@/lib/client/springs";
import type { Mate } from "@/lib/together/types";
import s from "./together.module.css";
import { Who } from "./Who";
import type { TogetherWords } from "./words";

/** Below this there is only room for the lantern. */
const NAME_NEEDS = 54;
/** How far it may lie over the fold between the two pages. */
const OVER_FOLD = 16;

/** A small paper marker at the edge of the page, beside the line each friend is at. It moves with them and never moves the page. */
export function Markers({ text, mates, page, words: t }: { text: RefObject<HTMLElement | null>; mates: Mate[]; page: (sentence: string) => string; words: TogetherWords }) {
  return <div className={s.markers}>{mates.map((mate) => mate.place?.at && <Marker key={mate.key} text={text} mate={mate} at={mate.place.at} label={mate.place.writing ? t.writing(mate.name) : t.reading(mate.name, page(mate.place.at))} />)}</div>;
}

function Marker({ text, mate, at, label }: { text: RefObject<HTMLElement | null>; mate: Mate; at: string; label: string }) {
  const own = useRef<HTMLDivElement>(null);
  const stood = useRef<number | null>(null);
  useLayoutEffect(() => {
    const [root, el] = [text.current, own.current];
    if (!root || !el) return;
    const place = (move: boolean) => {
      const line = root.querySelector(`[data-sentence="${at}"]`)?.getClientRects()[0];
      el.dataset.here = String(line !== undefined);
      if (!line || root.closest("[data-dive]")) return;
      const paper = (el.offsetParent ?? root).getBoundingClientRect();
      const words = root.getBoundingClientRect();
      // On two pages the marker keeps to its own margin. On one it may stand out over the edge of the book.
      const room = window.innerWidth > 1040 ? words.left - paper.left - 8 + OVER_FOLD : Math.min(120, words.left - 10);
      el.dataset.named = String(room >= NAME_NEEDS);
      el.style.maxWidth = `${room}px`;
      const y = Math.round(line.top - paper.top + line.height / 2 - el.offsetHeight / 2);
      if (y === stood.current) return;
      const still = !move || stood.current === null || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      stood.current = y;
      animate(el, { y }, still ? { duration: 0 } : springs.page);
    };
    place(true);
    const sizes = new ResizeObserver(() => place(false));
    sizes.observe(root);
    return () => sizes.disconnect();
  }, [text, at]);
  return <div className={s.marker} ref={own} data-who={mate.tint % 4} title={label} role="img" aria-label={label}><Who tint={mate.tint}><b>{mate.name}</b></Who></div>;
}
