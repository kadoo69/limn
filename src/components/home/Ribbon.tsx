"use client";

import { useEffect, useRef, useState } from "react";
import s from "./Ribbon.module.css";
import { silkAlong, wayOf, type Silk, type Spot } from "./silk";
import { still } from "./still";

/** Where the carpet of the drawn city ends, where the cover under it bends, its middle and its width, as shares of city-dusk-1800.webp. */
const CARPET = { ends: 0.972, bends: 0.9848, middle: 0.4998, wide: 0.0119 };
/** The cut end keeps a little below the middle of the window. */
const SHARE = 0.57;

interface Laid { silk: Silk; wide: number; high: number; scroll: number; gate: number }

/** The page as it lies now. Only boxes that stand in the page anyway are asked, so nothing that waits to be laid out is laid out for this. */
function lay(main: HTMLElement): Laid | null {
  const top = main.getBoundingClientRect().top;
  const boxOf = (selector: string) => {
    const box = main.querySelector(selector)?.getBoundingClientRect();
    return box && { left: box.left, top: box.top - top, bottom: box.bottom - top, width: box.width, height: box.height };
  };
  const [city, together, shelf, stories, add, end, night] = ["[data-ribbon=city]", "[data-ribbon=together]", "#shelf", "#stories", "#add", "#end", "[data-ribbon=night]"].map(boxOf);
  const hero = main.firstElementChild?.getBoundingClientRect();
  if (!city?.width || !together || !shelf || !stories || !add || !end || !night || !hero) return null;
  const w = main.clientWidth;
  const phone = w <= 900;
  const x0 = city.left + city.width * CARPET.middle;
  const wide = city.width * CARPET.wide;
  const free = hero.bottom - top;
  const edge = phone ? 20 : Math.max(Math.min(64, Math.max(28, w * 0.0445)), w / 2 - 676);
  const inner = w - 2 * edge;
  let spots: Spot[];
  let [from, bend] = [city.top + city.height * CARPET.ends, city.top + city.height * CARPET.bends];
  if (phone) {
    // The first screen lies over its beginning, so it comes out at the right, beside the headline. Then it passes behind the bookcases, and between them it runs down the margin.
    from = bend = free - 28;
    const margin = w - 9;
    spots = [[w * 0.86, from], [w * 0.6, shelf.top + 60], [w * 0.9, together.top + 44], [margin, together.top + 128], [margin - 1, together.top + 330], [w * 0.62, together.bottom - 60], [w * 0.5, stories.top], [w * 0.5, end.top - 30], [w * 0.62, end.top + 26], [margin, end.top + 150], [margin - 2, end.top + (night.top - end.top) * 0.72], [w * 0.62, night.top + night.height * 0.66]];
  } else {
    const gap = Math.min(48, Math.max(18, w * 0.03));
    const between = edge + ((inner + gap) * 2) / 3 - gap / 2;
    const fold = edge + ((inner - 24) * 4) / 11 + 24 + ((inner - 24) * 7) / 22;
    const beside = w / 2 + Math.min(inner / 2, 560) + 6;
    const words = w / 2 + Math.min(w * 0.312, 482) + 44;
    spots = [
      [x0, from], [x0, shelf.top + 20], [beside, shelf.top + 250], [beside - 4, shelf.bottom - 20],
      // Behind the page that two friends read.
      [x0 + 30, together.top + 190], [x0 - 10, (together.top + together.bottom) / 2], [x0 - 30, together.bottom - 92],
      [between - 5, stories.top + 330], [between - 2, stories.bottom - 40],
      // Behind the book of blank pages it goes over to the right, so that it comes out beside the last headline and not above it.
      [fold, add.top + 170], [words - 4, end.top + 16],
      [words + 8, end.top + (night.top - end.top) * 0.5], [w / 2 + night.width * 0.075, night.top + night.height * 0.5],
    ];
  }
  const silk = silkAlong(spots, { wide, bend, free: phone ? from : free, twist: end.top + (night.top - end.top) * 0.24, dusk: end.top - 60, night: end.top + 320 });
  return { silk, wide, high: window.innerHeight, scroll: document.documentElement.scrollHeight - window.innerHeight, gate: night.top + night.height * 0.86 };
}

/** The carpet of the city falls over its edge and runs down the page as the ribbon of a book, to the gate of the city by night. The cut end comes down with the reader. Where a browser cannot tie it to the scrolling, and for somebody who wants no movement, it is laid out already. */
export function Ribbon() {
  const root = useRef<HTMLDivElement>(null);
  const cut = useRef<HTMLDivElement>(null);
  const kept = useRef<HTMLDivElement>(null);
  const [laid, setLaid] = useState<Laid | null>(null);

  useEffect(() => {
    const main = root.current?.parentElement;
    if (!main) return;
    let asked = 0;
    const again = () => { cancelAnimationFrame(asked); asked = requestAnimationFrame(() => setLaid((was) => {
      const now = lay(main);
      return now && (was?.silk.cloth !== now.silk.cloth || was.scroll !== now.scroll || was.high !== now.high) ? now : was;
    })); };
    const watch = new ResizeObserver(again);
    // The first screen comes first.
    const wait = setTimeout(() => { watch.observe(main); watch.observe(document.documentElement); }, 700);
    return () => { clearTimeout(wait); cancelAnimationFrame(asked); watch.disconnect(); };
  }, []);

  useEffect(() => {
    const { ScrollTimeline } = window as unknown as { ScrollTimeline?: new (options: { source: Element; axis: "block" }) => AnimationTimeline };
    if (!laid || !ScrollTimeline || still() || !cut.current || !kept.current) return;
    const { silk, wide, high, scroll, gate } = laid;
    const half = wide / 2;
    const { style } = cut.current;
    style.clipPath = `polygon(-3000px -9999px, 3000px -9999px, 3000px 0, ${half}px 0, 0 ${-1.3 * half}px, ${-half}px 0, -3000px 0)`;
    const timeline = new ScrollTimeline({ source: document.documentElement, axis: "block" });
    const way = wayOf(silk.line, { hang: wide * 3.4, window: high, scroll, share: SHARE });
    const run = (what: Element, frames: Keyframe[]) => what.animate(frames, { timeline, fill: "both" } as KeyframeAnimationOptions);
    // The window on the ribbon goes down with its end, and the ribbon in it goes up by as much, so the cloth itself never moves.
    const all = [
      run(cut.current, way.map(({ at, x, y, turn }) => ({ offset: at, transform: `translate(${x - silk.left}px, ${y - silk.top}px) rotate(${turn}deg)` }))),
      run(kept.current, way.map(({ at, x, y, turn }) => ({ offset: at, transform: `rotate(${-turn}deg) translate(${silk.left - x}px, ${silk.top - y}px)` }))),
    ];
    // Behind the town, and out of the gate.
    const carpet = root.current?.parentElement?.querySelector("[data-ribbon=carpet]");
    if (carpet) {
      const from = Math.min(0.9, Math.max(0, (gate - SHARE * high) / scroll));
      all.push(run(carpet, [{ offset: 0, transform: "translateY(-101%)" }, { offset: from, transform: "translateY(-101%)" }, { offset: Math.max(from + 0.02, 0.985), transform: "none" }, { offset: 1, transform: "none" }]));
    }
    return () => {
      style.clipPath = "";
      all.forEach((one) => one.cancel());
    };
  }, [laid]);

  const silk = laid?.silk;
  return (
    <div ref={root} className={s.ribbon} aria-hidden="true">
      {silk && (
        <div style={{ left: silk.left, top: silk.top, width: silk.width, height: silk.height }}>
          <div ref={cut} className={s.cut}>
            <div ref={kept}>
              <svg width={silk.width} height={silk.height} viewBox={`${silk.left} ${silk.top} ${silk.width} ${silk.height}`}>
                <linearGradient id="silk" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={silk.top} y2={silk.top + silk.height}>
                  {silk.shades.map(({ y, colour }, i) => <stop key={i} offset={((y - silk.top) / silk.height).toFixed(5)} stopColor={colour} />)}
                </linearGradient>
                <path className={s.far} d={silk.cloth} transform="translate(7 9)" />
                <path className={s.near} d={silk.cloth} transform="translate(2.5 3)" />
                <path fill="url(#silk)" d={silk.cloth} />
                <path className={s.sheen} d={silk.sheen} />
                {silk.hems.map((hem, i) => <path key={i} className={s.hem} d={hem} strokeWidth={laid.wide * 0.055} />)}
              </svg>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}