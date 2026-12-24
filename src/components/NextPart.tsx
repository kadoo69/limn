"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import s from "./Paper.module.css";
import { CutEdge } from "./PaperScene";

/** The end of a part. The foot of the page lifts when it is reached, and the next part is already lying under it. */
export function NextPart({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  // It starts lifted, and is only laid flat while it is still out of sight, so it is never found shut.
  const [flat, setFlat] = useState(false);
  useEffect(() => {
    if (!root.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(([{ intersectionRatio, boundingClientRect }]) => {
      if (intersectionRatio >= 0.4) {
        setFlat(false);
        seen.disconnect();
      } else if (intersectionRatio === 0 && boundingClientRect.top >= window.innerHeight) setFlat(true);
    }, { threshold: [0, 0.4] });
    seen.observe(root.current);
    return () => seen.disconnect();
  }, []);
  return (
    <div className={`${s.tones} ${s.under}`} data-flat={flat} ref={root}>
      <span className={s.foot} aria-hidden="true"><span /><CutEdge down /></span>
      <div className={s.told}>{children}</div>
      <svg className={s.hills} viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 100V52C50 30 98 30 150 46C214 66 262 60 314 40C350 27 380 30 400 38V100Z" />
        <path d="M0 100V76C60 88 110 84 168 70C232 54 292 62 340 76C366 83 386 82 400 78V100Z" />
      </svg>
    </div>
  );
}
