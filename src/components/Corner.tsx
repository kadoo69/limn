"use client";

import { animate, motionValue, type MotionValue } from "motion";
import { useEffect, useEffectEvent, useRef, type PointerEvent } from "react";
import { springs } from "@/lib/client/springs";
import s from "./Corner.module.css";
import { Who } from "./together/Who";

/** How far the corner is lifted, where 1 is all of it: as it lies, under the hand, and where letting go turns the page. */
const REST = 0.15;
const NEAR = 0.21;
const OVER = 0.5;
const SIZE = 300;
const NOT_HERE = "input, textarea, select, dialog, [contenteditable], [data-sentence], [role=radio], [role=dialog], [data-dive]";

/** The lower corner of the last page. It lifts a little when it is seen. Pressed, dragged over, or with the right arrow key, the page turns. */
export function Corner({ label, friend, onTurn }: { label: string; /** Whose folded note lies on the next page. */ friend: { tint: number } | null; onTurn: () => void }) {
  const root = useRef<HTMLButtonElement>(null);
  const lift = useRef<MotionValue<number> | null>(null);
  const held = useRef(false);
  const dragged = useRef(false);
  const turn = useEffectEvent(onTurn);

  useEffect(() => {
    const el = root.current;
    const fold = el?.querySelector<HTMLElement>("[data-fold]");
    const under = el?.querySelector<HTMLElement>("[data-under]");
    if (!el || !fold || !under) return;
    const by = motionValue(0.02);
    lift.current = by;
    const draw = (v: number) => {
      const size = Math.max(0.02, v);
      fold.style.transform = `scale(${size})`;
      under.style.transform = `scale(${1 / size})`;
    };
    draw(by.get());
    const undrawn = by.on("change", draw);
    let seen = false;
    const sight = new IntersectionObserver(([{ isIntersecting }]) => {
      if (isIntersecting && !seen) animate(by, REST, springs.page);
      seen = isIntersecting;
    }, { threshold: 0.7 });
    sight.observe(el);
    const listening = new AbortController();
    window.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" || !seen || e.defaultPrevented || e.repeat || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (e.target instanceof Element && e.target.closest(NOT_HERE)) return;
      e.preventDefault();
      turn();
    }, { signal: listening.signal });
    return () => {
      undrawn();
      by.stop();
      sight.disconnect();
      listening.abort();
    };
  }, []);

  const settle = (to: number) => lift.current && animate(lift.current, to, springs.small);
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    held.current = true;
    dragged.current = false;
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    if (!held.current || !lift.current) return;
    // The tip of the paper stays under the finger.
    const box = e.currentTarget.getBoundingClientRect();
    const to = (box.right - e.clientX + box.bottom - e.clientY) / 2 / SIZE;
    if (to > NEAR + 0.03) dragged.current = true;
    if (!dragged.current) return;
    lift.current.stop();
    lift.current.set(Math.min(1, Math.max(REST, to)));
  };
  const up = () => {
    if (!held.current) return;
    held.current = false;
    if (!dragged.current) return;
    if ((lift.current?.get() ?? 0) >= OVER) return onTurn();
    void settle(REST);
  };
  const lost = () => {
    held.current = false;
    void settle(REST);
  };
  return (
    <button
      type="button" ref={root} className={s.corner} aria-label={label} title={label}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={lost}
      onPointerEnter={(e) => e.pointerType === "mouse" && !held.current && void settle(NEAR)} onPointerLeave={() => !held.current && void settle(REST)}
      onClick={(e) => (e.detail === 0 || !dragged.current) && onTurn()}
    >
      <span className={s.fold} data-fold aria-hidden="true">
        <span className={s.beneath}>
          <span className={s.under} data-under>{friend && <span className={s.note} data-who={friend.tint % 4}><Who tint={friend.tint}>{null}</Who></span>}</span>
        </span>
        <span className={s.flap} />
      </span>
    </button>
  );
}
