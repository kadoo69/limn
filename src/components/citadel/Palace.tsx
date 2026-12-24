"use client";

import { startTransition, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import type { SceneCitadel } from "@/lib/citadel/types";
import type { Box, City, CityBook } from "@/lib/client/city/city";
import { langOfText } from "@/lib/client/levels";
import { lampStore } from "@/lib/client/lamp";
import { lightOf } from "./Building";
import b from "./Building.module.css";
import { FlatPalace } from "./FlatPalace";
import s from "./Palace.module.css";
import { say } from "./words";
import { World } from "./world";

export interface PalaceBook { citadel: SceneCitadel; title: string; author: string }
export interface PalaceProps {
  /** The books the reader has read, in the order they were read. */
  books: PalaceBook[];
  /** The book whose building the view has gone to. */
  open: string | null;
  onOpen: (bookId: string) => void;
  /** Whole sentences from these books, as they stand there, to print on the open pages. The first two are used. */
  print?: string[];
  /** The open building in full: a Citadel or a Walk with `bare` set. It takes over once the view has arrived. */
  children?: ReactNode;
}

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const GLOW = { bright: 1, dim: 0.4, out: 0, empty: 0, shut: 0 };
const cityBook = ({ citadel }: PalaceBook): CityBook => ({ bookId: citadel.bookId, rooms: citadel.towers.map((t) => t.rooms.length), light: citadel.towers.flatMap((t) => t.rooms.map((r) => GLOW[lightOf(r)])) });
/** The room under the picture for one line of words, in pixels. */
const FOOT = 76;

/** Everything read so far, as one city of paper that stands up out of one open book. Each book is a district, and every lit window is an idea. */
export function Palace(props: PalaceProps) {
  const [flat, setFlat] = useState(false);
  const fail = useCallback(() => setFlat(true), []);
  return flat ? <World value="flat"><FlatPalace {...props} /></World> : <DeepPalace {...props} onFail={fail} />;
}

function DeepPalace({ books, open, onOpen, print, children, onFail }: PalaceProps & { onFail: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const doors = useRef<HTMLDivElement>(null);
  const [city, setCity] = useState<City | null>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  /** A reader whose address led to a book is in it from the start. */
  const [arrived, setArrived] = useState(open);
  const [over, setOver] = useState<number | null>(null);
  const lamp = useSyncExternalStore(lampStore.subscribe, lampStore.get, lampStore.getOnServer);
  const tall = useSyncExternalStore(watchShape, () => window.innerWidth / window.innerHeight < 0.8, () => false);

  /** The city is built again only when a book or a room is new. Lamps that come and go only change the light. */
  const shape = JSON.stringify(books.map(({ citadel }) => [citadel.bookId, citadel.towers.map((t) => t.rooms.length)]));
  const index = open === null ? -1 : books.findIndex((book) => book.citadel.bookId === open);
  const latest = useRef({ books, lamp, print, index });
  useEffect(() => { latest.current = { books, lamp, print, index }; });

  useEffect(() => {
    const cancel = new AbortController();
    let made: City | null = null;
    const element = canvas.current!;
    void (async () => {
      try {
        const { createCity } = await import("@/lib/client/city/city");
        const font = getComputedStyle(document.body).getPropertyValue("--book");
        await Promise.all([`300 40px ${font}`, `400 25px ${font}`].map((f) => document.fonts.load(f)));
        if (cancel.signal.aborted) return;
        const now = latest.current;
        made = await createCity(element, {
          books: now.books.map(cityBook), title: say.palace, night: now.lamp, quiet: still(), foot: FOOT, signal: cancel.signal, print: now.print ?? [],
          onPlace: (next) => startTransition(() => setBoxes(next)),
        });
        if (cancel.signal.aborted) return made.dispose();
        setCity(made);
        if (latest.current.index >= 0) made.startIn(latest.current.index); else made.open();
      } catch (error) {
        if (process.env.NODE_ENV === "development" && !cancel.signal.aborted) console.warn(error);
        if (!cancel.signal.aborted) onFail();
      }
    })();
    element.addEventListener("webglcontextlost", onFail);
    return () => {
      element.removeEventListener("webglcontextlost", onFail);
      cancel.abort();
      made?.dispose();
      setCity(null);
    };
  }, [shape, tall, onFail]);

  useEffect(() => city?.lamp(lamp), [city, lamp]);
  useEffect(() => city?.relight(books.map((book) => cityBook(book).light)), [city, books]);
  const last = useRef(-1);
  useEffect(() => {
    if (!city) return;
    let left = false;
    void city.visit(index < 0 ? null : index).then(() => {
      if (left) return;
      startTransition(() => setArrived(open));
      if (index >= 0) { last.current = index; return; }
      if (last.current >= 0) doors.current?.querySelectorAll<HTMLElement>("button")[last.current]?.focus({ preventScroll: true });
      last.current = -1;
    });
    return () => { left = true; };
  }, [city, index, open]);

  // Someone who came through the gate with the keyboard goes on from the first thing they can press.
  const page = useRef<HTMLDivElement>(null);
  const near = open !== null && arrived === open;
  const came = useRef(near);
  useEffect(() => {
    if (near && !came.current && document.activeElement === document.body) page.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    came.current = near;
  }, [near]);

  const touch = (next: number | null) => { setOver(next); city?.touch(next); };
  /** The arrow keys go to the nearest building that way. */
  const step = (e: KeyboardEvent) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const all = [...(doors.current?.querySelectorAll<HTMLElement>("button") ?? [])];
    const from = boxes[all.indexOf(document.activeElement as HTMLElement)];
    if (!way || !from) return;
    e.preventDefault();
    const middle = (box: Box) => [box.left + box.width / 2, box.top + box.height / 2];
    const [x, y] = middle(from);
    const off = boxes.map((box) => { const [bx, by] = middle(box); const along = (bx - x) * way[0] + (by - y) * way[1]; const aside = Math.abs((bx - x) * way[1]) + Math.abs((by - y) * way[0]); return along > 8 ? along + aside * 2 : Infinity; });
    const best = Math.min(...off);
    if (best < Infinity) all[off.indexOf(best)].focus();
  };
  // The book stays on the page while its gate closes behind the reader.
  const [kept, setKept] = useState<ReactNode>(null);
  if (open !== null && children && children !== kept) setKept(children);
  const inside = open !== null || arrived !== null ? (open !== null ? children : kept) : null;
  const seen = over === null ? null : books[over];
  const depth = useMemo(() => boxes.map((box) => Math.round(box.top + box.height)), [boxes]);

  return (
    <section className={`${s.palace} ${b.tones}`} data-lamplit data-open={open !== null} data-near={near} data-ready={city !== null} aria-label={say.palace}>
      <canvas ref={canvas} className={s.city} aria-hidden="true" />
      <div ref={doors} className={s.doors} inert={open !== null} onKeyDown={step}>
        {books.map(({ citadel, title, author }, i) => (
          <button
            key={citadel.bookId} type="button" data-book={citadel.bookId} className={s.door} aria-label={author ? `${title}, ${author}` : title} lang={langOfText(title, "en-IN")}
            style={boxes[i] ? { left: boxes[i].left, top: boxes[i].top, width: boxes[i].width, height: boxes[i].height, zIndex: depth[i] } : { visibility: "hidden" }}
            onClick={() => { touch(null); onOpen(citadel.bookId); }} onPointerEnter={(e) => e.pointerType === "mouse" && touch(i)} onPointerLeave={() => touch(null)} onFocus={() => touch(i)} onBlur={() => touch(null)}
          />
        ))}
      </div>
      <p className={s.words} data-on={boxes.length > 0 && open === null && arrived === null} aria-hidden="true">
        <span data-on={!seen}>{say.city}</span>
        {seen && <span key={seen.citadel.bookId} className={s.name} data-on lang={langOfText(seen.title, "en-IN")}>{seen.title}{seen.author && <i>{seen.author}</i>}</span>}
      </p>
      {inside && <div ref={page} className={s.near} data-left={open === null} inert={!near}><World value={city ?? "coming"}>{inside}</World></div>}
    </section>
  );
}

function watchShape(listener: () => void) {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
}
