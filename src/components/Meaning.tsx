"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import s from "./Meaning.module.css";
import { useShut } from "./useShut";

/** The reader has gone on once the page has moved this far. */
const READ_ON = 150;

/** What a hard word means, on a small slip under it. It is there at once and goes when they read on. x, y: the foot of the word, on the paper. */
export function Meaning({ x, y, term, says, termLang, lang, onShut }: { x: number; y: number; term: string; says: string; termLang: string; lang: string; onShut: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  useShut(root, true, onShut);
  useLayoutEffect(() => {
    const el = root.current;
    const paper = el?.offsetParent?.getBoundingClientRect();
    if (!el || !paper) return;
    const from = Math.max(12, 12 - paper.left);
    const to = Math.min(paper.width, window.innerWidth - paper.left) - el.offsetWidth - 12;
    const left = Math.round(Math.max(from, Math.min(x - 24, to)));
    el.style.left = `${left}px`;
    // Under the word, or over it at the foot of the window.
    const under = y + 9;
    el.style.top = `${Math.round(under + paper.top + el.offsetHeight < window.innerHeight - 10 ? under : y - 44 - el.offsetHeight)}px`;
  }, [x, y, says]);
  useEffect(() => {
    const began = window.scrollY;
    const gone = new AbortController();
    window.addEventListener("scroll", () => {
      if (Math.abs(window.scrollY - began) < READ_ON) return;
      gone.abort();
      onShut();
    }, { passive: true, signal: gone.signal });
    return () => gone.abort();
  }, [onShut]);
  return <div className={s.meaning} ref={root} role="status"><i className="unseen" lang={termLang}>{term}: </i><span lang={lang}>{says}</span></div>;
}
