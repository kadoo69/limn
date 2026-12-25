/* eslint-disable @next/next/no-img-element -- Already the right sizes, and needed for the first paint. */
import { Fragment, type CSSProperties } from "react";
import small from "./art/city-dusk-1000.webp";
import large from "./art/city-dusk-1800.webp";
import litSmall from "./art/city-lit-1000.webp";
import litLarge from "./art/city-lit-1800.webp";
import places from "./art/city.json";
import s from "./CityPicture.module.css";

type Place = { box: number[]; windows: Record<string, number[]> };
/** Where the house of every book is in the picture, and the window of every idea in it, as shares of the picture. */
const PLACES: Record<string, Place> = places;

/** Room around a house, for its light on the street. */
const AROUND = 0.018;
const PANE = { width: 0.016, height: 0.032 };

/** Windows that burn like a candle seen from far away, each at its own pace in seconds. */
const TWINKLES: [bookId: string, nodeId: string, pace: number][] = [
  ["william-james-habit", "wasted-feeling", 5.3], ["bacon-essays", "scorners-of-money", 4.4], ["marcus-aurelius-meditations", "revenge-by-difference", 6.1],
  ["premchand-sahitya-ka-uddeshya", "kaal-pratibimb", 4.9], ["thoreau-walden", "morning-is-wakefulness", 5.7], ["gandhi-hind-swaraj", "machinery-impoverishes", 6.6],
];
/** Dark windows in which somebody lights a candle and puts it out again, all over the city: which one, how long one evening lasts in seconds, and how far into it the page begins. */
const EVENINGS: [bookId: string, nodeId: string, pace: number, from: number][] = [
  ["bacon-essays", "read-to-weigh", 17, 0.62], ["franklin-autobiography", "reading-repairs-schooling", 19, 0.12], ["tagore-nationalism", "limits-keep-health", 16, 0.81],
  ["marcus-aurelius-meditations", "harm-is-opinion", 21, 0.35], ["premchand-sahitya-ka-uddeshya", "kamzori-prem", 18, 0.5], ["mill-on-liberty", "silencing-half", 15, 0.05],
  ["adam-smith-division-of-labour", "self-interest", 20, 0.72], ["wollstonecraft-rights-of-woman", "one-rule-of-right", 17, 0.24], ["emerson-self-reliance", "foolish-consistency", 22, 0.9],
  ["thoreau-walden", "luxury-as-hindrance", 16, 0.43], ["gandhi-hind-swaraj", "majority-can-be-wrong", 19, 0.57], ["gandhi-hind-swaraj", "cure-without-control", 23, 0.16],
];
/** The five flights of the road, each with two pairs of lamps: the middle of the road, and the height of both pairs. Read off city-dusk-1800.webp, so look at them again when the city is drawn anew. */
const FLIGHTS = [[0.5, 0.338, 0.396], [0.4256, 0.46, 0.52], [0.5875, 0.583, 0.642], [0.5, 0.704, 0.763], [0.5, 0.876, 0.911]];

const percent = (v: number) => `${(v * 100).toFixed(2)}%`;

/** One piece of the lit picture, laid exactly over the same piece of the dusky one. */
const piece = (left: number, top: number, width: number, height: number) => ({
  left: percent(left), top: percent(top), width: percent(width), height: percent(height),
  backgroundSize: `${percent(1 / width)} ${percent(1 / height)}`, backgroundPosition: `${percent(left / (1 - width))} ${percent(top / (1 - height))}`,
});

export interface Light { bookId: string; nodeId?: string }

const windowAt = (bookId: string, nodeId: string) => {
  const at = PLACES[bookId]?.windows[nodeId];
  if (!at) throw new Error(`The city has no window for ${bookId} ${nodeId}.`);
  return at;
};
const paneAt = (x: number, y: number) => piece(x - PANE.width / 2, y - PANE.height / 2, PANE.width, PANE.height);

/** What lives in the city while nobody asks it anything. It never changes, so it is made once. */
const EVENING = (
  <div className={s.evening}>
    {FLIGHTS.map(([x, high, low], i) => <i key={i} className={s.lamps} style={{ left: percent(x), top: percent(high), height: percent(low - high) }} />)}
    {TWINKLES.map(([bookId, nodeId, pace]) => {
      const [x, y] = windowAt(bookId, nodeId);
      return <i key={nodeId} className={s.twinkle} style={{ left: percent(x), top: percent(y), animationDuration: `${pace}s` }} />;
    })}
    {EVENINGS.map(([bookId, nodeId, pace, from]) => {
      const [x, y] = windowAt(bookId, nodeId);
      const time = { animationDuration: `${pace}s`, animationDelay: `${(-pace * from).toFixed(1)}s` };
      return <Fragment key={nodeId}><i className={s.home} style={{ ...paneAt(x, y), ...time }} /><i className={s.candle} style={{ left: percent(x), top: percent(y), ...time }} /></Fragment>;
    })}
  </div>
);

/** The city of the books on the shelf at dusk, as a still picture in which a few lights breathe. The house of the book that speaks lights up, its window first. */
export function CityPicture({ light }: { light: Light | null }) {
  const place = light && PLACES[light.bookId];
  const [left, top, width, height] = place?.box ?? [];
  const pane = place && light.nodeId ? place.windows[light.nodeId] : undefined;
  const [x, y] = pane ?? [left + width / 2, top + height / 2];
  return (
    <div className={s.city} aria-hidden="true" style={{ "--lit-large": `url(${litLarge.src})`, "--lit-small": `url(${litSmall.src})` } as CSSProperties}>
      <img className={s.picture} src={large.src} srcSet={`${small.src} 1000w, ${large.src} 1800w`} sizes="(max-width: 900px) 100vw, 60vw" width={large.width} height={large.height} alt="" fetchPriority="high" />
      {EVENING}
      {place && (
        <div key={`${light.bookId} ${light.nodeId}`} className={s.light}>
          <svg className={s.beam} viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <linearGradient id="beam-side" gradientUnits="userSpaceOnUse" x1={x * 100} y1="0" x2="-6" y2="0"><stop stopColor="#ffe7ac" stopOpacity="0.85" /><stop offset="1" stopColor="#ffd98a" stopOpacity="0.3" /></linearGradient>
              <linearGradient id="beam-down" gradientUnits="userSpaceOnUse" x1="0" y1={y * 100} x2="0" y2="104"><stop stopColor="#ffe7ac" stopOpacity="0.9" /><stop offset="1" stopColor="#ffd98a" stopOpacity="0.2" /></linearGradient>
            </defs>
            <path className={s.side} fill="url(#beam-side)" d={`M${x * 100} ${y * 100 - 1}L-6 40V60L${x * 100} ${y * 100 + 1}Z`} />
            <path className={s.down} fill="url(#beam-down)" d={`M${x * 100 - 0.6} ${y * 100}L14 104H66L${x * 100 + 0.6} ${y * 100}Z`} />
          </svg>
          <i className={s.house} style={piece(left - AROUND, top - AROUND, width + 2 * AROUND, height + 2 * AROUND)} />
          {pane && <i className={s.pane} style={paneAt(x, y)} />}
          <i className={s.glow} style={{ left: percent(x), top: percent(y) }} />
        </div>
      )}
    </div>
  );
}