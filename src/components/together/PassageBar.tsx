"use client";

import { useLayoutEffect, useRef } from "react";
import { useShut } from "../useShut";
import s from "./together.module.css";
import type { TogetherWords } from "./words";

interface Props {
  /** Where the words are, on the paper. */
  spot: { x: number; y: number };
  words: TogetherWords;
  /** Whose highlight lies there already, if any. */
  whose: string | null;
  marked: boolean;
  /** Hard words among them. */
  meanings: { term: string; says: string }[];
  onMark: () => void;
  onNote: (from: { x: number; y: number }) => void;
  onAsk: () => void;
  onShut: () => void;
}

/** What can be done with the words that were just chosen, right beside them. */
export function PassageBar({ spot, words: t, whose, marked, meanings, onMark, onNote, onAsk, onShut }: Props) {
  const root = useRef<HTMLDivElement>(null);
  useShut(root, true, onShut);
  const { x, y } = spot;
  useLayoutEffect(() => {
    const el = root.current;
    const paper = el?.offsetParent?.getBoundingClientRect();
    if (!el || !paper) return;
    const [from, to] = [Math.max(12, 12 - paper.left), Math.min(paper.width, window.innerWidth - paper.left) - el.offsetWidth - 12];
    el.style.left = `${Math.round(Math.max(from, Math.min(x - el.offsetWidth / 2, to)))}px`;
    // Over the line, or under it when the bar at the top would cover it.
    const over = y - el.offsetHeight - 10;
    el.style.top = `${Math.round(over + paper.top > 84 ? over : y + 40)}px`;
  }, [x, y, whose, meanings.length]);
  return (
    <div className={s.choose} ref={root} role="group" aria-label={t.choose} lang={t.lang} data-keep-pen>
      {whose && <p>{whose}</p>}
      {meanings.map((m) => <p key={m.term}><b>{m.term}</b>: {m.says}</p>)}
      <div>
        <button type="button" data-does="highlight" onClick={onMark}>{marked ? t.takeOff : t.highlight}</button>
        <button type="button" data-does="note" onClick={(e) => { const { left, top } = e.currentTarget.getBoundingClientRect(); onNote({ x: left, y: top }); }}>{t.note}</button>
        <button type="button" data-does="ask" onClick={onAsk}>{t.ask}</button>
      </div>
    </div>
  );
}
