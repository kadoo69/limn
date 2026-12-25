"use client";

import { animate } from "motion/react";
import { memo, startTransition, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { langOfText } from "@/lib/client/levels";
import { Glow, Still } from "./Building";
import b from "./Building.module.css";
import c from "./Citadel.module.css";
import { hills } from "./hills";
import { COVER, PAGE, placeOf } from "./layout";
import { countOf, type PalaceBook, type PalaceProps as Props } from "./Palace";
import s from "./FlatPalace.module.css";
import { say } from "./words";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** A press that moved further than this was a drag. */
const SLIP = 6;
/** As many buildings as a wide screen shows at the start of the road. */
const FIRST = 3;
/** The way back out, and a breath. */
const KINDLE_MS = 1_350;

/** The same books drawn flat, for a browser that cannot show them in depth: one long landscape with a building for each. */
export function FlatPalace({ books, open, onOpen, kindled = null, onKindled, asleep = false, children }: Props) {
  const world = useRef<HTMLDivElement>(null);
  const road = useRef<HTMLDivElement>(null);
  const [arrived, setArrived] = useState<string | null>(null);
  /** Only the first few are drawn before the page can be used. The rest follow at once, in small steps. */
  const [all, setAll] = useState(false);
  useEffect(() => startTransition(() => setAll(true)), []);
  const doors = () => [...(road.current?.querySelectorAll<HTMLButtonElement>("[data-book]") ?? [])];
  // Nothing can run up this road, so the window lights once the view is back outside.
  const caught = useRef(onKindled);
  useEffect(() => { caught.current = onKindled; });
  const lit = open === null && kindled ? `${kindled.bookId}/${kindled.nodeId}` : null;
  useEffect(() => {
    if (lit === null) return;
    const timer = setTimeout(() => caught.current?.(), still() ? 0 : KINDLE_MS);
    return () => clearTimeout(timer);
  }, [lit]);
  useApproach(world, open, setArrived);
  useWheel(road);

  /** The building nearest the middle, or one further along. */
  const goTo = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const them = doors();
    const middle = window.innerWidth / 2;
    const focused = them.findIndex((door) => door === document.activeElement);
    const off = them.map((door) => { const { left, width } = door.getBoundingClientRect(); return Math.abs(left + width / 2 - middle); });
    const next = focused >= 0 ? focused + step : off.indexOf(Math.min(...off)) + (Math.min(...off) > 40 ? 0 : step);
    const door = them[Math.max(0, Math.min(them.length - 1, next))];
    door?.focus({ preventScroll: true });
    door?.scrollIntoView({ inline: "center", block: "nearest", behavior: still() ? "auto" : "smooth" });
  };
  const drag = useDrag(road);
  const count = books.length + 1;

  return (
    <section className={`${s.palace} ${b.tones}`} data-lamplit data-open={open !== null} aria-label={say.palace} style={{ "--count": count } as CSSProperties}>
      <div ref={world} className={s.world} inert={open !== null}>
        <div className={s.sun} aria-hidden="true" />
        {/* The light all the windows share is kept here, because the browser stops painting a plot that is out of view. */}
        <svg className={s.far} viewBox="0 0 6000 300" preserveAspectRatio="none" aria-hidden="true"><Glow /><path d={hills(6000, 300, 120, 78, [3, 7, 13])} /></svg>
        <svg className={s.middle} viewBox="0 0 9000 436" preserveAspectRatio="none" aria-hidden="true"><path d={hills(9000, 436, 130, 60, [5, 11, 23])} /></svg>
        <div ref={road} className={s.road} data-road onKeyDown={goTo} {...drag}>
          <div className={s.land}>
            <svg className={s.ground} viewBox="0 0 9000 100" preserveAspectRatio="none" aria-hidden="true"><path d={hills(9000, 100, 14, 9, [9, 17, 31])} /></svg>
            <ol className={s.plots}>
              {books.map((book, i) => <Plot key={book.citadel.bookId} book={book} drawn={all || i < FIRST} here={open === book.citadel.bookId} gone={arrived === book.citadel.bookId} onOpen={onOpen} asleep={asleep} />)}
              {books.length > 0 && !asleep && <li className={`${s.plot} ${s.free}`}><p><span className={s.title}>{say.openGround}</span><span className={s.author}>{say.openGroundHow}</span></p></li>}
            </ol>
          </div>
        </div>
      </div>
      {/* Where a citadel stands when it is seen whole. It is measured, never shown. */}
      <div className={`${s.frame} ${c.camera}`} aria-hidden="true"><div data-frame className={c.view} /></div>
      {arrived && <div className={s.near}>{children}</div>}
    </section>
  );
}

/** One book's own piece of ground, with a still picture of its building. */
const Plot = memo(function Plot({ book, drawn, here, gone, asleep, onOpen }: { book: PalaceBook; drawn: boolean; here: boolean; gone: boolean; asleep: boolean; onOpen: Props["onOpen"] }) {
  const { citadel, title, author } = book;
  const [lit, all] = countOf(book);
  const place = placeOf(citadel);
  const high = place.ground + PAGE + COVER + 24;
  return (
    <li className={s.plot} data-here={here}>
      <button type="button" data-book={citadel.bookId} className={s.building} data-gone={gone} onClick={() => onOpen(citadel.bookId)}>
        <svg className={s.still} viewBox={`0 0 ${place.w} ${high}`} data-ratio={place.w / place.h} style={{ "--w": place.w, "--h": high } as CSSProperties} aria-hidden="true">
          {drawn && <Still scene={citadel} place={place} />}
        </svg>
        <span className={s.title} lang={langOfText(title, "en-IN")}>{title}</span>
        <span className={s.author}>{author}</span>
        <span className={s.author}>{asleep ? say.ideas(all) : say.lit(lit, all)}</span>
      </button>
    </li>
  );
});

/** The view goes to a building without a cut. When it arrives, the still picture and the living one are the same size in the same place. */
function useApproach(world: React.RefObject<HTMLDivElement | null>, open: string | null, setArrived: (bookId: string | null) => void) {
  const was = useRef<{ x: number; y: number; zoom: number } | null>(null);
  const last = useRef<string | null>(null);
  useLayoutEffect(() => {
    const land = world.current;
    if (!land || (!open && !was.current)) return;
    const road = land.querySelector<HTMLElement>("[data-road]");
    /** Going in, the road also rolls until the building is in the middle. Coming out, it stays where it is. */
    let [start, along] = [road?.scrollLeft ?? 0, 0];
    const put = (t: number, { x, y, zoom }: { x: number; y: number; zoom: number }) => {
      const z = zoom ** t;
      const share = Math.abs(zoom - 1) < 0.02 ? t : (z - 1) / (zoom - 1);
      if (road && along) road.scrollLeft = start + along * share;
      land.style.transform = `translate(${(x * share).toFixed(2)}px, ${(y * share).toFixed(2)}px) scale(${z.toFixed(4)})`;
    };
    if (open) {
      const picture = land.querySelector<SVGElement>(`[data-book="${CSS.escape(open)}"] svg`);
      const frame = land.parentElement?.querySelector<HTMLElement>("[data-frame]");
      if (!picture || !frame) return;
      frame.style.setProperty("--ratio", picture.dataset.ratio ?? "1");
      land.style.transform = "";
      const [from, to, stage] = [picture.getBoundingClientRect(), frame.getBoundingClientRect(), land.getBoundingClientRect()];
      const zoom = to.width / from.width;
      start = road?.scrollLeft ?? 0;
      along = from.left + from.width / 2 - (to.left + to.width / 2);
      const left = from.left - along - stage.left;
      was.current = { zoom, x: to.left - stage.left - left * zoom, y: to.top - stage.top - (from.top - stage.top) * zoom };
      last.current = open;
    }
    const goal = was.current;
    if (!goal) return;
    const end = () => {
      land.style.willChange = "";
      if (open) {
        // The road can only stop on a whole pixel, so what is left over is put right here.
        const [picture, frame] = [land.querySelector(`[data-book="${CSS.escape(open)}"] svg`), land.parentElement?.querySelector("[data-frame]")];
        if (picture && frame) goal.x += frame.getBoundingClientRect().left - picture.getBoundingClientRect().left;
        [start, along] = [road?.scrollLeft ?? 0, 0];
        put(1, goal);
        return startTransition(() => setArrived(open));
      }
      land.style.transform = "";
      was.current = null;
      land.querySelector<HTMLElement>(`[data-book="${CSS.escape(last.current ?? "")}"]`)?.focus({ preventScroll: true });
    };
    if (!open) setArrived(null);
    if (still()) { put(open ? 1 : 0, goal); end(); return; }
    land.style.willChange = "transform";
    const run = animate(open ? 0 : 1, open ? 1 : 0, { duration: 1.15, ease: [0.5, 0, 0.16, 1], onUpdate: (t) => put(t, goal), onComplete: end });
    return () => run.stop();
  }, [open, world, setArrived]);
}

/** A wheel that only turns up and down moves along the road. */
function useWheel(road: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const el = road.current;
    if (!el) return;
    const turn = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
    };
    el.addEventListener("wheel", turn, { passive: false });
    return () => el.removeEventListener("wheel", turn);
  }, [road]);
}

/** Drag with a mouse. Fingers and pens already have the browser's own scrolling, which is smoother than ours could be. */
function useDrag(road: React.RefObject<HTMLDivElement | null>) {
  const held = useRef<{ x: number; from: number; last: number; at: number; speed: number; moved: boolean } | null>(null);
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || !road.current) return;
      held.current = { x: e.clientX, from: road.current.scrollLeft, last: e.clientX, at: e.timeStamp, speed: 0, moved: false };
    },
    onPointerMove: (e: PointerEvent) => {
      const h = held.current;
      if (!h || !road.current) return;
      if (!h.moved && Math.abs(e.clientX - h.x) < SLIP) return;
      if (!h.moved) road.current.setPointerCapture(e.pointerId);
      h.moved = true;
      h.speed = (h.last - e.clientX) / Math.max(1, e.timeStamp - h.at);
      [h.last, h.at] = [e.clientX, e.timeStamp];
      road.current.scrollTo({ left: h.from + h.x - e.clientX });
    },
    onPointerUp: () => {
      const h = held.current;
      if (h?.moved && !still()) road.current?.scrollBy({ left: h.speed * 320, behavior: "smooth" });
      // The click that ends a drag comes right after this, and is not a press.
      setTimeout(() => { held.current = null; }, 0);
    },
    onPointerCancel: () => { held.current = null; },
    onClickCapture: (e: React.MouseEvent) => { if (held.current?.moved) { e.preventDefault(); e.stopPropagation(); } },
  };
}
