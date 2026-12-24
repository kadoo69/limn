"use client";

import { useEffect, useRef, useState } from "react";
import s from "./Losing.module.css";

interface Line { x: number; y: number; w: number }

/** An author's line with the pen under it, drawn one printed line after the other. Its parent must be positioned. */
export function Marked({ children, drawn }: { children: string; drawn: boolean }) {
  const words = useRef<HTMLElement>(null);
  const [lines, setLines] = useState<Line[]>([]);
  useEffect(() => {
    const block = words.current?.parentElement;
    if (!block) return;
    const measure = () => {
      const from = block.getBoundingClientRect();
      setLines([...words.current!.getClientRects()].filter((r) => r.width > 2).map((r) => ({ x: r.left - from.left, y: Math.round(r.bottom - from.top), w: r.width })));
    };
    const watch = new ResizeObserver(measure);
    watch.observe(block);
    void document.fonts.ready.then(measure);
    return () => watch.disconnect();
  }, []);
  return (
    <>
      <mark className={s.line} ref={words}>{children}</mark>
      {lines.map(({ x, y, w }, i) => (
        <i key={i} className={s.stroke} data-drawn={drawn} aria-hidden="true" style={{ left: x, top: y, width: w, transitionDelay: drawn ? `${i * 260}ms` : "0ms" }} />
      ))}
    </>
  );
}
