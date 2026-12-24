"use client";

import { animate, motionValue, styleEffect } from "motion";
import { useEffect, useRef } from "react";

const DRIFT = { type: "spring", visualDuration: 1.1, bounce: 0 } as const;

/** The pool of light on the page at night. It drifts after the hand, or after the words being read aloud. */
export function LampLight({ aloud }: { aloud: boolean }) {
  const pool = useRef<HTMLDivElement>(null);
  const place = useRef<{ x: ReturnType<typeof motionValue<number>>; y: ReturnType<typeof motionValue<number>> } | null>(null);
  useEffect(() => {
    if (!pool.current) return;
    const x = motionValue(window.innerWidth / 2);
    const y = motionValue(window.innerHeight * 0.42);
    place.current = { x, y };
    return styleEffect(pool.current, { x, y });
  }, []);
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const go = (x: number, y: number) => {
      const at = place.current;
      if (!at || still) return;
      // It leans towards the hand sideways, so the whole line stays lit.
      animate(at.x, window.innerWidth / 2 + (x - window.innerWidth / 2) * 0.25, DRIFT);
      animate(at.y, Math.min(window.innerHeight * 0.8, Math.max(window.innerHeight * 0.2, y)), DRIFT);
    };
    if (aloud) {
      const follow = () => {
        const lit = document.querySelector("[data-lit]")?.getBoundingClientRect();
        if (lit && lit.height > 0) go(window.innerWidth / 2, lit.top + lit.height / 2);
      };
      follow();
      const timer = window.setInterval(follow, 400);
      return () => clearInterval(timer);
    }
    const moved = (e: PointerEvent) => e.pointerType === "mouse" && go(e.clientX, e.clientY);
    window.addEventListener("pointermove", moved, { passive: true });
    return () => window.removeEventListener("pointermove", moved);
  }, [aloud]);
  return <div className="lamplight" aria-hidden="true"><div ref={pool} /></div>;
}
