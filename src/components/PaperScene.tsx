"use client";

import type { CSSProperties, PointerEvent } from "react";
import s from "./Paper.module.css";
import { sceneOf } from "./paperScenes";

/** The picture a page is cut open on. deep: 0 on its edge, 1 as far in as it goes. The sheets nearest the eye pass by first. */
export function PaperScene({ bookId, deep }: { bookId: string; deep: number }) {
  const lean = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const { left, width } = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--lean", (((e.clientX - left) / width - 0.5) * 2).toFixed(2));
  };
  return (
    <div className={`${s.tones} ${s.scene}`} data-through style={{ "--deep": deep } as CSSProperties} aria-hidden="true" onPointerMove={lean} onPointerLeave={(e) => e.currentTarget.style.setProperty("--lean", "0")}>
      {sceneOf(bookId).map(({ near, art, moves }, i) => (
        <span key={i} className={s.sheet} style={{ "--near": near, "--i": i } as CSSProperties}>
          <svg viewBox="0 0 344 360"><g style={moves}>{art}</g></svg>
        </span>
      ))}
    </div>
  );
}

/** Where a sheet of paper was cut by hand. It throws its shadow on whatever lies behind. */
export function CutEdge({ down = false }: { down?: boolean }) {
  return (
    <svg className={s.edge} data-down={down} viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden="true">
      <path d={down ? "M-4 0V13L0 14C48 24 104 20 160 13C226 5 286 8 330 15C360 19 384 18 400 12L404 12V0Z" : "M-4 24V15H0C44 4 92 3 150 10C214 18 270 20 322 11C352 6 380 6 400 11H404V24Z"} />
    </svg>
  );
}
