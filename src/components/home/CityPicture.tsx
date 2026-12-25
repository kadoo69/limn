/* eslint-disable @next/next/no-img-element -- Already the right sizes, and needed for the first paint. */
import type { CSSProperties, ReactNode } from "react";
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
const percent = (v: number) => `${(v * 100).toFixed(2)}%`;

/** One piece of the lit picture, laid exactly over the same piece of the dusky one. */
const piece = (left: number, top: number, width: number, height: number) => ({
  left: percent(left), top: percent(top), width: percent(width), height: percent(height),
  backgroundSize: `${percent(1 / width)} ${percent(1 / height)}`, backgroundPosition: `${percent(left / (1 - width))} ${percent(top / (1 - height))}`,
});

export interface Light { bookId: string; nodeId?: string }

/** The city of the books on the shelf at dusk, as a still picture. The house of the book that speaks lights up, its window first. */
export function CityPicture({ className, light, children }: { className: string; light: Light | null; children?: ReactNode }) {
  const place = light && PLACES[light.bookId];
  const [left, top, width, height] = place?.box ?? [];
  const pane = place && light.nodeId ? place.windows[light.nodeId] : undefined;
  const [x, y] = pane ?? [left + width / 2, top + height / 2];
  return (
    <div className={`${s.city} ${className}`} aria-hidden="true" style={{ "--lit-large": `url(${litLarge.src})`, "--lit-small": `url(${litSmall.src})` } as CSSProperties}>
      <img className={s.picture} src={large.src} srcSet={`${small.src} 1000w, ${large.src} 1800w`} sizes="(max-width: 900px) 100vw, 60vw" width={large.width} height={large.height} alt="" fetchPriority="high" />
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
          {pane && <i className={s.pane} style={piece(x - PANE.width / 2, y - PANE.height / 2, PANE.width, PANE.height)} />}
          <i className={s.glow} style={{ left: percent(x), top: percent(y) }} />
        </div>
      )}
      {children}
    </div>
  );
}
/** Whether a house stands in the left half, so that whoever comes forward stands beside it. */
CityPicture.leftOf = (bookId: string) => { const [left, , width] = PLACES[bookId]?.box ?? [0, 0, 0]; return left + width / 2 < 0.5; };