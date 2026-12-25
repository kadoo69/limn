"use client";

import { startTransition, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import type { SceneCitadel } from "@/lib/citadel/types";
import type { City, CityBook, Place } from "@/lib/client/city/city";
import { langOfText } from "@/lib/client/levels";
import { lampStore } from "@/lib/client/lamp";
import { LanternMark } from "./lanterns";
import b from "./Building.module.css";
import { FlatPalace } from "./FlatPalace";
import s from "./Palace.module.css";
import { say } from "./words";
import { World } from "./world";

/** tint: the reader's own lamp among those of the book. Left out, it is the first one. */
export interface PalaceBook { citadel: SceneCitadel; title: string; author: string; tint?: number }
/** One window that lights now, and whose lamps burn in it. */
export interface Kindling { bookId: string; nodeId: string; people: { name: string; tint: number }[] }
export interface PalaceProps {
  /** The books the reader has read, in the order they were read. */
  books: PalaceBook[];
  /** The book whose building the view has gone to. */
  open: string | null;
  onOpen: (bookId: string) => void;
  /** Whole sentences from these books, as they stand there, to print on the open pages. The first two are used. */
  print?: string[];
  /** The window to go to next. It holds an ember. */
  next?: { bookId: string; nodeId: string | null } | null;
  /** The window a light runs to while the reader watches. onKindled: it has caught. */
  kindled?: Kindling | null;
  onKindled?: () => void;
  /** What the city shows is still to be read: its houses sleep, and pressing one begins the book. */
  asleep?: boolean;
  /** Words that say what this place is stand over it, so on a phone it begins lower. */
  told?: boolean;
  /** The picture alone, with no name on it. */
  plain?: boolean;
  /** The open building in full: a Citadel or a Walk with `bare` set. It takes over once the view has arrived. */
  children?: ReactNode;
}

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const GLOW = { bright: 1, dim: 0.4, out: 0 };
/** The lamps of friends, as they look at night. The first is the reader's own colour, which is seen as the light of the window itself. */
const COLOURS = ["#f2622c", "#ffe2bd", "#ffae78", "#dc8a78"];
const roomsOf = ({ citadel }: PalaceBook) => citadel.towers.flatMap((t) => t.rooms);
const own = (book: PalaceBook) => roomsOf(book).map((r) => (r.read ? "bright" : r.object ? (r.lamps.find((l) => l.tint === (book.tint ?? 0))?.lit ?? "out") : "out"));
/** How many windows are lit in one book, and how many there are. */
export const countOf = (book: PalaceBook): [number, number] => { const all = own(book); return [all.filter((l) => l !== "out").length, all.length]; };
const cityBook = (book: PalaceBook): CityBook => ({
  bookId: book.citadel.bookId, rooms: book.citadel.towers.map((t) => t.rooms.length), light: own(book).map((lit) => GLOW[lit]),
  friends: roomsOf(book).flatMap((r, room) => r.lamps.filter((l) => l.lit !== "out" && l.tint !== (book.tint ?? 0)).map((l) => ({ room, tint: l.tint, colour: COLOURS[l.tint % COLOURS.length] }))),
});
type Slip = Place & { unnamed: boolean };
/** The room over and under the picture for words, in pixels. A phone has them one below the other. */
const HEAD = { wide: 58, tall: 104, told: 198 };
const FOOT = { wide: 104, tall: 156, asleep: 204 };
/** How long the eye stays at a house whose window has lit, before all the names are there again. */
const STAY_MS = 2_700;

/** Everything read so far, as one city of paper that stands up out of one open book. Each book is a district, and every lit window is an idea that is remembered, or a scene of a story that has been read. */
export function Palace(props: PalaceProps) {
  const [flat, setFlat] = useState(false);
  const fail = useCallback(() => setFlat(true), []);
  return flat ? <World value="flat"><FlatPalace {...props} /></World> : <DeepPalace {...props} onFail={fail} />;
}

function DeepPalace({ books, open, onOpen, print, next = null, kindled = null, onKindled, asleep = false, told = false, plain = false, children, onFail }: PalaceProps & { onFail: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const doors = useRef<HTMLDivElement>(null);
  const [city, setCity] = useState<City | null>(null);
  const [boxes, setBoxes] = useState<Slip[]>([]);
  const [held, setHeld] = useState<Kindling | null>(null);
  /** A reader whose address led to a book is in it from the start. */
  const [arrived, setArrived] = useState(open);
  const [over, setOver] = useState<number | null>(null);
  const lamp = useSyncExternalStore(lampStore.subscribe, lampStore.get, lampStore.getOnServer);
  const tall = useSyncExternalStore(watchShape, () => window.innerWidth / window.innerHeight < 0.8, () => false);

  /** The city is built again only when a book or a room is new. Lamps that come and go only change the light. */
  const shape = JSON.stringify(books.map(({ citadel }) => [citadel.bookId, citadel.towers.map((t) => t.rooms.length)]));
  const index = open === null ? -1 : books.findIndex((book) => book.citadel.bookId === open);
  const latest = useRef({ books, lamp, print, index, asleep, told });
  useEffect(() => { latest.current = { books, lamp, print, index, asleep, told }; });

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
          books: now.books.map(cityBook), title: say.palace, night: now.lamp, quiet: still(), head: HEAD[!tall ? "wide" : now.told ? "told" : "tall"], foot: FOOT[!tall ? "wide" : now.asleep ? "asleep" : "tall"], signal: cancel.signal, print: now.print ?? [],
          onPlace: (places, panes) => startTransition(() => setBoxes(settle(places, now.books.map((book) => linesOf(book.title, roomOf(tall, now.books.length))), panes, tall ? 6.1 : 7))),
          // The names stand on the paper, so they go where it goes.
          onMove: (by) => { const all = doors.current?.children; if (all) for (let i = 0; i < all.length; i++) (all[i] as HTMLElement).style.transform = `translate3d(${by[i * 2].toFixed(1)}px, ${by[i * 2 + 1].toFixed(1)}px, 0)`; },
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
  useEffect(() => city?.relight(books.map(cityBook)), [city, books]);
  const windowOf = (at: { bookId: string; nodeId: string | null } | null) => {
    const book = at ? books.findIndex((b) => b.citadel.bookId === at.bookId) : -1;
    const room = book < 0 ? -1 : roomsOf(books[book]).findIndex((r) => r.nodeId === at!.nodeId);
    return room < 0 ? null : { book, room };
  };
  const meant = JSON.stringify(windowOf(kindled ? null : next));
  useEffect(() => city?.mean(JSON.parse(meant) as { book: number; room: number } | null), [city, meant]);
  const catching = useRef({ kindled, windowOf });
  useEffect(() => { catching.current = { kindled, windowOf }; });
  const last = useRef(-1);
  useEffect(() => {
    if (!city) return;
    let left = false;
    void city.visit(index < 0 ? null : index).then(() => {
      if (left) return;
      startTransition(() => setArrived(open));
      if (index >= 0) { last.current = index; return; }
      // After a window has lit, the eye is on it, and the next step is in the foot of the page.
      if (last.current >= 0 && !catching.current.kindled) doors.current?.querySelectorAll<HTMLElement>("button")[last.current]?.focus({ preventScroll: true });
      last.current = -1;
    });
    return () => { left = true; };
  }, [city, index, open]);

  // A light runs up the road to the window, and the names wait until the eye has gone out again.
  const caught = useRef(onKindled);
  useEffect(() => { caught.current = onKindled; });
  const lit = open === null && kindled ? `${kindled.bookId}/${kindled.nodeId}` : null;
  useEffect(() => {
    if (!city || lit === null) return;
    const { kindled: one, windowOf: find } = catching.current;
    const at = find(one);
    if (!one || !at) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let left = false;
    setHeld(one);
    void city.kindle(at).then(() => {
      if (left) return;
      caught.current?.();
      timer = setTimeout(() => setHeld(null), still() ? 0 : STAY_MS);
    });
    return () => { left = true; clearTimeout(timer); setHeld(null); };
  }, [city, lit]);

  // Someone who came through the gate with the keyboard goes on from the first thing they can press.
  const page = useRef<HTMLDivElement>(null);
  const near = open !== null && arrived === open;
  const came = useRef(near);
  useEffect(() => {
    if (near && !came.current && document.activeElement === document.body) page.current?.querySelector<HTMLElement>(window.matchMedia("(hover: hover) and (pointer: fine)").matches ? "textarea, .press" : ".press")?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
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
    const middle = (box: Place) => [box.left + box.width / 2, box.top + box.height / 2];
    const [x, y] = middle(from);
    const off = boxes.map((box) => { const [bx, by] = middle(box); const along = (bx - x) * way[0] + (by - y) * way[1]; const aside = Math.abs((bx - x) * way[1]) + Math.abs((by - y) * way[0]); return along > 8 ? along + aside * 2 : Infinity; });
    const best = Math.min(...off);
    if (best < Infinity) all[off.indexOf(best)].focus();
  };
  // The book stays on the page while its gate closes behind the reader.
  const [kept, setKept] = useState<ReactNode>(null);
  if (open !== null && children && children !== kept) setKept(children);
  const inside = open !== null || arrived !== null ? (open !== null ? children : kept) : null;
  const depth = useMemo(() => boxes.map((box) => Math.round(box.top + box.height)), [boxes]);

  const front = over === null ? undefined : boxes[over];
  const out = boxes.length > 0 && open === null && arrived === null;

  return (
    <section className={`${s.palace} ${b.tones}`} data-lamplit data-open={open !== null} data-near={near} data-ready={city !== null} data-names={out && !held && !plain} data-held={held !== null} aria-label={say.palace}>
      <canvas ref={canvas} className={s.city} aria-hidden="true" />
      <div ref={doors} className={s.doors} inert={open !== null} onKeyDown={step}>
        {books.map((book, i) => {
          const { citadel: { bookId }, title, author } = book;
          const box = boxes[i];
          const here = held?.bookId === bookId;
          const lang = langOfText(title, "en-IN");
          return (
            <button
              key={bookId} type="button" data-book={bookId} className={s.door} data-held={here} aria-label={say.house(title, author, countOf(book), asleep)} lang={lang}
              style={box ? { left: box.left, top: box.top, width: box.width, height: box.height, zIndex: over === i || here ? 9_999 : depth[i], "--x": `${box.middle - box.left}px`, "--y": `${box.foot - box.top}px` } as CSSProperties : { visibility: "hidden" }}
              onClick={() => { touch(null); onOpen(bookId); }} onPointerEnter={(e) => e.pointerType === "mouse" && touch(i)} onPointerLeave={() => touch(null)} onFocus={(e) => e.currentTarget.matches(":focus-visible") && touch(i)} onBlur={() => touch(null)}
            >
              {over === i || here ? (
                <span className={s.card} aria-hidden="true">
                  <b>{title}</b>
                  {here ? <span className={s.people}>{held.people.map((p) => <span key={p.tint}><LanternMark tint={p.tint} />{p.name}</span>)}</span> : <><i>{author}</i><span>{asleep ? say.ideas(own(book).length) : say.lit(...countOf(book))}<em>{asleep ? say.begin : say.goIn}</em></span></>}
                </span>
              ) : !box?.unnamed && <span className={s.tag} data-under={front !== undefined && box !== undefined && covers(front, box)} aria-hidden="true">{linesOf(title, roomOf(tall, books.length)).map((line) => <span key={line}>{line}</span>)}</span>}
            </button>
          );
        })}
      </div>
      {inside && <div ref={page} className={s.near} data-left={open === null} inert={!near}><World value={city ?? "coming"}>{inside}</World></div>}
    </section>
  );
}

/** A title as it is said: without what comes after a colon, and without the second half of a very long one. */
export function shortTitle(title: string): string {
  const [first] = title.split(/\s*[:;(]/);
  const all = first.trim() || title;
  return all.length > 34 && all.includes(",") ? all.slice(0, all.indexOf(",")) : all;
}

/** The same title on a slip of paper: one line, or two that are as even as they can be. */
function linesOf(title: string, room: number): string[] {
  const all = shortTitle(title);
  if (all.length <= room) return [all];
  const words = all.replace(/^(The|A|An) /, "").split(" ");
  const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  const lines = cuts.toSorted((a, b) => Math.max(...a.map((l) => l.length)) - Math.max(...b.map((l) => l.length)))[0] ?? [all];
  return lines.map((line) => (line.length > room ? `${line.slice(0, room - 1).trimEnd()}…` : line));
}
/** How many letters one line has. */
const roomOf = (tall: boolean, count: number) => (tall || count > 7 ? 19 : 30);

/** Moves every slip a little along its own wall of earth, so that it covers no window and no other slip. letter: how wide one is, in pixels. */
function settle(places: Place[], lines: string[][], panes: Float32Array, letter: number): Slip[] {
  const laid = places.map((place, i) => ({ x: place.middle, y: place.foot, w: Math.max(...lines[i].map((line) => line.length)) * letter + 20, h: lines[i].length * 15 + 8 }));
  // The first ones make room for the last ones only when everybody has been asked more than once.
  for (let round = 0; round < 8; round++) places.forEach((place, i) => {
    const { w, h } = laid[i];
    const wide = Math.max(26, place.width * 0.38);
    let best = { cost: Infinity, x: place.middle, y: place.foot };
    for (const down of [0, 5, -5, 10, -10, 15, -15, 20, 25]) for (const along of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8, 1, -1, 1.2, -1.2, 1.4, -1.4]) {
      const [x, y] = [place.middle + along * wide, place.foot + down];
      let cost = Math.abs(along) * 1.1 + Math.abs(down) * 0.07;
      for (let p = 0; p < panes.length; p += 2) if (Math.abs(panes[p] - x) < w / 2 + 4 && Math.abs(panes[p + 1] - y) < h / 2 + 6) cost += 3;
      for (const one of laid) {
        const [across, over] = [(one.w + w) / 2 + 5 - Math.abs(one.x - x), (one.h + h) / 2 + 3 - Math.abs(one.y - y)];
        // The deeper it lies under another, the worse, so that two that cannot part at once still move apart.
        if (one !== laid[i] && across > 0 && over > 0) cost += 20 + Math.min(across, over) * 4;
      }
      if (cost < best.cost) best = { cost, x, y };
    }
    Object.assign(laid[i], { x: best.x, y: best.y });
  });
  // A name that finds no room of its own is left out. The house can still be pressed, and it says its name then.
  const shown: typeof laid = [];
  return places.map((place, i) => {
    const one = laid[i];
    const unnamed = shown.some((other) => Math.abs(other.x - one.x) < (other.w + one.w) / 2 && Math.abs(other.y - one.y) < (other.h + one.h) / 2);
    if (!unnamed) shown.push(one);
    return { ...place, middle: one.x, foot: one.y, unnamed };
  });
}

/** Two houses whose names would lie under the slip of the one that has come forward. */
const covers = (a: { middle: number; foot: number }, b: { middle: number; foot: number }) => Math.abs(a.middle - b.middle) < 210 && b.foot - a.foot > -118 && b.foot - a.foot < 34;

function watchShape(listener: () => void) {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
}
