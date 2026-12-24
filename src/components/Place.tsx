"use client";

import { useEffect, useRef } from "react";
import { lampStore } from "@/lib/client/lamp";
import { PlaceView } from "@/lib/client/place/placeView";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import s from "./Place.module.css";

/** The place the book is about. It arrives as the book is opened, and stays behind and around it while it is read. */
export function Place({ reader, state }: { reader: Reader; state: ReaderState }) {
  const root = useRef<HTMLDivElement>(null);
  const view = useRef<PlaceView | null>(null);
  const { parts } = reader;
  const partAt = (id: string | null) => Math.max(0, parts.findIndex((p) => p.topic.id === id));
  const reading = state.phase === "reading";
  const at = partAt(state.part);
  // Before the book is opened, the place of the part it will open at is made ready.
  const soon = reading ? null : partAt(reader.upcoming()?.topic.id ?? null);

  useEffect(() => {
    if (!root.current) return;
    const place = new PlaceView(root.current, reader.book.id, parts.length - 1);
    view.current = place;
    const unlit = lampStore.subscribe(() => place.relight());
    let open = reader.getState();
    const unread = reader.subscribe(() => {
      const now = reader.getState();
      if (now.part !== open.part || now.phase !== open.phase) place.hold();
      open = now;
    });
    const near = ({ target }: Event) => target instanceof Element && target.closest("[data-lit-lamp]") && void place.lampSoon();
    const listening = new AbortController();
    for (const kind of ["pointerover", "focusin"]) document.addEventListener(kind, near, { passive: true, signal: listening.signal });
    window.addEventListener("resize", place.resize, { signal: listening.signal });
    return () => {
      unlit();
      unread();
      listening.abort();
      place.close();
      view.current = null;
    };
  }, [reader, parts]);

  useEffect(() => {
    if (soon === null) return;
    view.current?.leave();
    view.current?.prepare(soon);
  }, [soon]);
  useEffect(() => {
    if (reading) void view.current?.show(at);
  }, [reading, at]);
  useEffect(() => view.current?.resize(), [state.textSize]);

  // How far into the picture the reader is. Each line of the dive goes one step further.
  const { dive, skip } = state;
  const deep = dive ? (dive.over ? 1 : 0.4 + (0.6 * dive.at) / dive.stops.length) : skip ? (skip.over ? 0.2 : 0.5) : 0;
  useEffect(() => view.current?.deep(deep), [deep]);

  return <div className={s.place} ref={root} aria-hidden="true" />;
}
