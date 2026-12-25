/* eslint-disable @next/next/no-img-element -- Already the right sizes. */
import type { CSSProperties } from "react";
import small from "./art/night-1000.webp";
import large from "./art/night-1800.webp";
import widest from "./art/night-2600.webp";
import carpet from "./art/night-carpet.webp";
import litSmall from "./art/night-lit-1000.webp";
import litLarge from "./art/night-lit-1800.webp";
import night from "./art/night.json";
import { litPlaces, type KeptIdeas } from "./kept";
import s from "./NightCity.module.css";
import { percent, piece } from "./piece";

/** One window and nothing of the next one, so that as many are lit as the line above the city says. */
const WINDOW = { width: 0.012, height: 0.042 };
/** The lamps stand in pairs beside the road, so one light is drawn for two of them. */
const PAIRS = night.lamps.filter((_, i) => i % 2 === 0).map(([x, y], i) => [(x + night.lamps[i * 2 + 1][0]) / 2, y]);
const FIRST = night.windows["seneca-shortness-of-life"]["long-enough-if-used"];
const [left, top, width, height] = night.carpet;

/** The city of the books by night, long and low. Every window that burns stands for an idea the reader keeps. For somebody new, the first one glows like an ember. */
export function NightCity({ className, kept, near }: { className: string; kept: KeptIdeas; near: boolean }) {
  const places = litPlaces(kept);
  return (
    <div className={className} data-ribbon="night" aria-hidden="true" style={near ? { "--lit-small": `url(${litSmall.src})`, "--lit-large": `url(${litLarge.src})` } as CSSProperties : undefined}>
      <img className={s.picture} src={large.src} srcSet={`${small.src} 1000w, ${large.src} 1800w, ${widest.src} 2600w`} sizes="(max-width: 900px) 180vw, 100vw" width={large.width} height={large.height} alt="" loading="lazy" decoding="async" />
      <span className={s.carpet} style={{ left: percent(left), top: percent(top), width: percent(width), height: percent(height) }}><img data-ribbon="carpet" src={carpet.src} width={carpet.width} height={carpet.height} alt="" loading="lazy" /></span>
      {PAIRS.map(([x, y], i) => <i key={i} className={s.lamps} style={{ left: percent(x), top: percent(y) }} />)}
      {places.map(([x, y], i) => <i key={i} className={s.window} style={piece(x - WINDOW.width / 2, y - WINDOW.height / 2, WINDOW.width, WINDOW.height)} />)}
      {/* A few of them burn like candles. */}
      {places.slice(0, 6).map(([x, y], i) => <i key={i} className={s.candle} style={{ left: percent(x), top: percent(y), animationDuration: `${6.1 + ((i * 13) % 29) / 10}s` }} />)}
      {places.length === 0 && <i className={s.ember} style={{ left: percent(FIRST[0]), top: percent(FIRST[1]) }} />}
    </div>
  );
}