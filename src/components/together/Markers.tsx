"use client";

import { animate, motionValue, styleEffect } from "motion";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { springs } from "@/lib/client/springs";
import type { Mate } from "@/lib/together/types";
import s from "./together.module.css";
import { Who } from "./Who";
import type { TogetherWords } from "./words";
import { Dots } from "./Writing";

/** Below this there is only room for the lantern. */
const NAME_NEEDS = 54;
/** How far it may lie over the fold between the two pages. */
const OVER_FOLD = 16;

/** A small paper marker at the edge of the page, beside the line each friend is at. It moves with them and never moves the page. */
export function Markers({ text, mates, page, words: t }: { text: RefObject<HTMLElement | null>; mates: Mate[]; page: (sentence: string) => string; words: TogetherWords }) {
  return <div className={s.markers}>{mates.map((mate) => mate.place?.at && <Marker key={mate.key} text={text} mate={mate} at={mate.place.writing ?? mate.place.at} label={mate.place.writing ? t.writing(mate.name) : t.reading(mate.name, page(mate.place.at))} />)}</div>;
}

function Marker({ text, mate, at, label }: { text: RefObject<HTMLElement | null>; mate: Mate; at: string; label: string }) {
  const own = useRef<HTMLDivElement>(null);
  const busy = mate.place?.writing != null;
  const stood = useRef<number | null>(null);
  const [y] = useState(() => motionValue(0));
  useLayoutEffect(() => own.current ? styleEffect(own.current, { y }) : undefined, [y]);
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
      const to = Math.round(line.top - paper.top + line.height / 2 - el.offsetHeight / 2);
      if (to === stood.current) return;
      const still = !move || stood.current === null || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      stood.current = to;
      if (still) y.jump(to);
      else animate(y, to, springs.page);
    };
    place(true);
    const sizes = new ResizeObserver(() => place(false));
    sizes.observe(root);
    // While the book is being laid open its page is still small, so the marker is set again once it lies there.
    const opened = new MutationObserver(() => place(false));
    opened.observe(document.documentElement, { attributeFilter: ["data-book-out", "data-book-opening"] });
    return () => {
      sizes.disconnect();
      opened.disconnect();
    };
  }, [text, at, busy, y]);
  return <div className={s.marker} ref={own} data-who={mate.tint % 4} title={label} role="img" aria-label={label}><Who tint={mate.tint}><b>{mate.name}</b></Who>{mate.place?.writing && <Dots />}</div>;
}
