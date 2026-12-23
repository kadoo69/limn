"use client";

import { useEffect, useId, useRef } from "react";
import s from "./cover.module.css";

const WIDE = 220;
const ROW = 7.4;
const RISE = 40;
/** Rows drawn each second while the questions are being found, and once they are. */
const PACE = 0.55;
const RUSH = 40;

function rowPath(row: number[], y: number): string {
  const x = (i: number) => (i / (row.length - 1)) * WIDE;
  // Each row settles to flat at both ends, so the drawing sits on the cover as a plate would.
  const top = row.map((v, i) => y - (v / 99) ** 1.5 * RISE * Math.max(0, Math.sin((Math.PI * i) / (row.length - 1))) ** 1.5);
  let d = `M0 ${top[0].toFixed(1)}`;
  for (let i = 1; i < row.length; i += 1) {
    const mid = ((x(i - 1) + x(i)) / 2).toFixed(1);
    d += `C${mid} ${top[i - 1].toFixed(1)} ${mid} ${top[i].toFixed(1)} ${x(i).toFixed(1)} ${top[i].toFixed(1)}`;
  }
  return d;
}

/** The row holding the chapter's longest sentence. It is the one line in vermilion. */
function longest(rows: number[][]): number {
  const highs = rows.map((r) => Math.max(...r.slice(5, -5)));
  return highs.indexOf(Math.max(...highs));
}

interface Props {
  title: string;
  lang?: string;
  rows: number[][];
  /** "now" draws the rows one after another behind the light. "done" finishes them at once. */
  drawing?: "now" | "done";
}

/** The cover of a chapter the reader added, engraved with the rise and fall of its own sentences. */
export function OwnCover({ title, lang, rows, drawing }: Props) {
  const plate = useRef<SVGSVGElement>(null);
  const reached = useRef(0);
  const glow = useId();
  const red = longest(rows);

  useEffect(() => {
    const svg = plate.current;
    if (!svg || !drawing || rows.length === 0) return;
    const lines = [...svg.querySelectorAll<SVGPathElement>("[data-line]")];
    const light = svg.querySelector<SVGGElement>("[data-light]");
    let last = 0;
    let frame = 0;
    const paint = (at: number) => {
      lines.forEach((line, i) => {
        const share = Math.min(1, Math.max(0, at - i));
        line.style.strokeDashoffset = String(1 - share);
        line.parentElement?.style.setProperty("opacity", share > 0 ? "1" : "0");
      });
      const row = Math.min(lines.length - 1, Math.floor(at));
      const point = lines[row].getPointAtLength(lines[row].getTotalLength() * Math.min(1, at - row));
      light?.setAttribute("transform", `translate(${point.x} ${point.y})`);
    };
    const step = (now: number) => {
      const passed = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      reached.current = Math.min(lines.length, reached.current + passed * (drawing === "done" ? RUSH : PACE));
      paint(reached.current);
      if (reached.current < lines.length) frame = requestAnimationFrame(step);
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) paint((reached.current = lines.length));
    else frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [drawing, rows]);

  return (
    <span className={s.cover}>
      <span className={s.title} lang={lang}>{title}</span>
      {rows.length > 0 && (
        <svg ref={plate} className={s.plate} viewBox={`-6 ${-RISE - 4} ${WIDE + 12} ${(rows.length - 1) * ROW + RISE + 12}`} aria-hidden="true">
          {rows.map((row, i) => {
            const d = rowPath(row, i * ROW);
            return (
              <g key={i} style={drawing ? { opacity: 0 } : undefined}>
                <path d={`${d}V${i * ROW + 2}H0Z`} className={s.under} />
                <path d={d} data-line className={i === red ? s.red : s.line} pathLength={1} strokeDasharray={drawing ? 1 : undefined} strokeDashoffset={drawing ? 1 : undefined} />
              </g>
            );
          })}
          {drawing && (
            <g data-light className={s.light}>
              <radialGradient id={glow}><stop offset="0" stopColor="#ff8c58" stopOpacity="0.75" /><stop offset="1" stopColor="#ff8c58" stopOpacity="0" /></radialGradient>
              <circle r="13" fill={`url(#${glow})`} /><circle r="3.2" className={s.dot} />
            </g>
          )}
        </svg>
      )}
    </span>
  );
}
