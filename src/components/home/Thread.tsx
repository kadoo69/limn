"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { still } from "./heroInk";
import s from "./Thread.module.css";

const LEAD = 0.7;
/** Below this width everything is one column, and the thread keeps to the margin. */
const NARROW = 760;

/**
 * One line drawn down the story as it is read, from what someone said to the words in the book.
 * It ties itself to every [data-knot], and an element knows when it has been reached.
 */
export function Thread({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const tip = useRef<HTMLElement>(null);

  useEffect(() => {
    const [box, path, light] = [root.current, line.current, tip.current];
    if (!box || !path || !light || still()) return;
    const knots = Array.from(box.querySelectorAll<HTMLElement>("[data-knot]"));
    let ties: { el: HTMLElement; x: number; y: number }[] = [];
    let total = 0;
    let at = 0;
    let furthest = 0;
    let frame = 0;

    const measure = () => {
      const from = box.getBoundingClientRect();
      const narrow = from.width <= NARROW;
      ties = knots.map((el) => {
        const r = el.getBoundingClientRect();
        const side = el.dataset.knot;
        const first = el.getClientRects()[0] ?? r;
        const y = side === "under" ? r.bottom + 14 : side === "line" ? first.bottom - 3 : r.top + r.height / 2;
        const x = side === "right" ? r.right + 14 : side === "under" ? r.left + r.width * 0.5 : first.left - 6;
        return { el, x: narrow ? 14 : x - from.left, y: y - from.top };
      });
      path.setAttribute("d", ties.map(({ x, y }, i) => {
        if (i === 0) return `M${x} ${y}`;
        const last = ties[i - 1];
        const reach = (y - last.y) * 0.5;
        return `C${last.x} ${last.y + reach} ${x} ${y - reach} ${x} ${y}`;
      }).join(""));
      total = path.getTotalLength();
      path.style.strokeDasharray = `${total}`;
      draw();
    };
    /** The thread only ever runs downward, so a height on the page is one place along it. */
    const lengthAt = (y: number) => {
      let [low, high] = [0, total];
      for (let i = 0; i < 14; i++) {
        const mid = (low + high) / 2;
        if (path.getPointAtLength(mid).y < y) low = mid;
        else high = mid;
      }
      return high;
    };
    const draw = () => {
      const along = lengthAt(at);
      const { x, y } = path.getPointAtLength(along);
      path.style.strokeDashoffset = `${total - along}`;
      light.style.transform = `translate(${x}px, ${y}px)`;
      const [first, last] = [ties[0], ties[ties.length - 1]];
      box.dataset.running = String(at > first.y && at < last.y);
      for (const tie of ties) if (furthest >= tie.y - 1) tie.el.dataset.reached = "true";
    };
    const step = () => {
      frame = 0;
      const want = window.innerHeight * LEAD - box.getBoundingClientRect().top;
      const end = ties[ties.length - 1].y;
      const goal = Math.max(furthest, Math.min(want, end));
      const gap = goal - at;
      if (Math.abs(gap) < 0.6) at = goal;
      else at += gap * 0.12;
      furthest = Math.max(furthest, at);
      draw();
      if (at !== goal) frame = requestAnimationFrame(step);
    };
    const wake = () => {
      frame ||= requestAnimationFrame(step);
    };

    box.dataset.live = "true";
    measure();
    wake();
    const watcher = new ResizeObserver(measure);
    watcher.observe(box);
    window.addEventListener("scroll", wake, { passive: true });
    return () => {
      watcher.disconnect();
      window.removeEventListener("scroll", wake);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={root} className={s.thread}>
      <svg aria-hidden="true"><path ref={line} /></svg>
      <i ref={tip} aria-hidden="true" />
      {children}
    </div>
  );
}
