"use client";

import { useEffect, useRef } from "react";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph } from "@/lib/types";
import { CutEdge } from "../CutEdge";
import { CloseIcon } from "../icons";
import s from "./story.module.css";
import { WhereWeWere, WhoIsWho } from "./Told";
import { useTold } from "./useTold";

/** Where we were and who is who, on a slip over the page for whoever has lost the thread. */
export function StorySoFar({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  const t = state.words;
  const root = useRef<HTMLElement>(null);
  const { recaps, people } = useTold(reader, t);
  const { parts } = reader;
  const at = parts.findIndex((p) => p.topic.id === state.part);
  useEffect(() => {
    root.current?.focus({ preventScroll: true });
    const close = () => reader.dispatch({ type: "so-far", open: false });
    const pressed = (e: KeyboardEvent) => e.key === "Escape" && close();
    const outside = (e: PointerEvent) => e.target instanceof Node && !root.current?.contains(e.target) && close();
    window.addEventListener("keydown", pressed);
    window.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("keydown", pressed);
      window.removeEventListener("pointerdown", outside);
    };
  }, [reader]);
  return (
    <section className="more-ways" ref={root} tabIndex={-1} aria-label={t.soFar} lang={t.lang}>
      <CutEdge />
      <div className={s.slip}>
        <WhereWeWere book={book} words={t} recaps={at < 0 ? recaps : recaps.filter(({ part }) => parts.indexOf(part) < at)} />
        <WhoIsWho book={book} reader={reader} words={t} people={people} />
      </div>
      <button type="button" className="round more-close" aria-label={t.close} title={t.close} onClick={() => reader.dispatch({ type: "so-far", open: false })}><CloseIcon /></button>
    </section>
  );
}
