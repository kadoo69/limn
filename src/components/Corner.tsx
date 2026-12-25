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

/** The page has to lie still this long at its end, so a long scroll never turns it by itself. */
const LIES_MS = 260;
/** Wheel events closer together than this belong to one push of the hand. */
const PUSH_MS = 160;
/** How far that push, or a finger, has to go. */
const PUSH = 150;

const elsewhere = (target: EventTarget | null) => target instanceof Element && target.closest("textarea, dialog, [role=dialog], .slip-down, .more-ways, .dive") !== null;

/** What is left of the push that turned the page does not carry the new one off its first line. */
function holdStill() {
  const ending = new AbortController();
  let last = performance.now();
  const done = setTimeout(() => ending.abort(), 1_500);
  ending.signal.addEventListener("abort", () => clearTimeout(done));
  window.addEventListener("wheel", (e) => {
    const now = performance.now();
    if (now - last > PUSH_MS) return ending.abort();
    last = now;
    e.preventDefault();
  }, { passive: false, signal: ending.signal });
}

/** The lower corner of the last page. It lifts a little when it is seen. Pressed, dragged over, with the right arrow key, or with one more scroll at the end, the page turns. */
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

    // One more scroll. It has to begin at the end of the page, after the page has come to rest there.
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const how = { passive: true, signal: listening.signal };
    let [cameAt, wheelAt, pushed, counts] = [-Infinity, -Infinity, 0, false];
    let lies = window.scrollY;
    let finger: number | null = null;
    let back = 0;
    const atEnd = () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    // The browser may already have moved the page for this very push, and says so only afterwards.
    const rested = () => atEnd() && window.scrollY === lies && performance.now() - cameAt > LIES_MS;
    const push = (far: number) => {
      if (!calm) {
        by.stop();
        by.set(REST + Math.max(0, Math.min(1, far / PUSH)) * (OVER - REST));
      }
      clearTimeout(back);
      back = window.setTimeout(() => void animate(by, REST, springs.small), 260);
    };
    window.addEventListener("scroll", () => [cameAt, lies] = [performance.now(), window.scrollY], how);
    window.addEventListener("wheel", (e) => {
      const now = performance.now();
      if (now - wheelAt > PUSH_MS) [pushed, counts] = [0, rested() && !elsewhere(e.target)];
      wheelAt = now;
      if (!counts || e.ctrlKey) return;
      pushed += e.deltaY * (e.deltaMode === 1 ? 32 : 1);
      if (pushed < PUSH) return push(pushed);
      counts = false;
      holdStill();
      turn();
    }, how);
    window.addEventListener("touchstart", (e) => (finger = e.touches.length === 1 && rested() && !elsewhere(e.target) ? e.touches[0].clientY : null), how);
    window.addEventListener("touchmove", (e) => finger !== null && push(finger - e.touches[0].clientY), how);
    window.addEventListener("touchend", (e) => {
      const far = finger === null ? 0 : finger - e.changedTouches[0].clientY;
      finger = null;
      if (far >= PUSH && atEnd()) turn();
    }, how);
    return () => {
      clearTimeout(back);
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
