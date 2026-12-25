"use client";

import { startTransition, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { still } from "./still";

/** The tab is at the note's line after this much of the way. The rest is for the note. */
const DOWN = 0.6;

interface Stroke { by?: string; left: number; top: number; width: number; height: number; from: number; to: number }

/** Where the first line of this lies. */
const lineOf = (what: Element) => {
  const words = document.createRange();
  words.selectNodeContents(what);
  return words.getClientRects()[0];
};

/** How far the tab has to go, and one stroke of a highlighter for each marked line, drawn while the tab is on that line. */
function strokesOf(page: HTMLElement): { far: number; strokes: Stroke[] } | null {
  const marks = [...page.querySelectorAll("mark")];
  const first = [...page.querySelectorAll("[data-text]")].map(lineOf).find(Boolean);
  const last = marks.length ? lineOf(marks[marks.length - 1]) : undefined;
  if (!first || !last || last.top <= first.top) return null;
  const box = page.getBoundingClientRect();
  const far = last.top - first.top;
  const line = (parseFloat(getComputedStyle(marks[0]).lineHeight) / far) * DOWN;
  const strokes = marks.flatMap((mark) => [...mark.getClientRects()].map((r) => {
    const at = ((r.top - first.top) / far) * DOWN;
    return { by: mark.dataset.by, left: r.left - box.left, top: r.top - box.top + r.height * 0.13, width: r.width, height: r.height * 0.78, from: Math.max(0, at - line * 0.4), to: at + line * 0.6 };
  }));
  return { far, strokes };
}

/** The page two friends read. What happens on it hangs on the scrolling alone: down plays it, up takes it back, and nothing runs by itself. The movement is in the style sheet. Here it is only measured, once for each layout, where the lines lie. Without scripts, in an older browser, or for somebody who wants no movement, it shows how it ends. */
export function Page({ className, stroke, children }: { className: string; stroke: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState<ReturnType<typeof strokesOf>>(null);
  useEffect(() => {
    const page = root.current;
    if (!page || still() || !CSS.supports("animation-timeline: view()")) return;
    let asked = 0;
    const quiet = window.requestIdleCallback ?? ((then: () => void) => window.setTimeout(then, 60));
    const never = window.cancelIdleCallback ?? window.clearTimeout;
    const watch = new ResizeObserver(() => { never(asked); asked = quiet(() => startTransition(() => setDrawn(strokesOf(page))), { timeout: 400 }); });
    watch.observe(page);
    // The page stays in the window for a while, so the bookcase below it is too far away to be laid out while the first screen loads, and it takes longer than one frame. That is done in a quiet moment, and not on the way down.
    let early = 0;
    const wait = setTimeout(() => { early = quiet(() => document.getElementById("shelf")?.style.setProperty("content-visibility", "visible")); }, 1200);
    return () => { clearTimeout(wait); never(early); never(asked); watch.disconnect(); };
  }, []);
  return (
    <div ref={root} className={className} aria-hidden="true" data-drawn={drawn ? "" : undefined} style={drawn ? { "--far": `${-drawn.far}px` } as CSSProperties : undefined}>
      {drawn?.strokes.map(({ by, from, to, ...box }, i) => <i key={i} className={stroke} data-by={by} style={{ ...box, "--from": from.toFixed(4), "--to": to.toFixed(4) } as CSSProperties} />)}
      {children}
    </div>
  );
}