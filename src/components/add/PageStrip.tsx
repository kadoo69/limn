"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { Range } from "@/lib/client/addChapter";
import { MAX_PAGES } from "@/lib/client/chapter";
import type { OpenBook } from "@/lib/client/pdf/open";
import { PageFace } from "./PageFace";
import s from "./add.module.css";

const GAP = 12;
const SPARE = 3;

interface Props {
  book: OpenBook;
  range: Range | null;
  /** True while the first page is chosen and the last is not. */
  open: boolean;
  /** Where to look. A new object scrolls there. */
  look: { page: number };
  /** Missing when the document is taken whole. */
  onTap?: (page: number) => void;
}

/** Every page of the book in one row. Only the pages in sight are drawn, so a thousand pages cost no more than ten. */
export function PageStrip({ book, range, open, look, onTap }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ left: 0, width: 0 });
  const [hover, setHover] = useState<number | null>(null);
  const [active, setActive] = useState(look.page);
  const wide = view.width > 520 ? 116 : 88;
  const step = wide + GAP;

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const measure = () => setView({ left: el.scrollLeft, width: el.clientWidth });
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    return () => {
      watcher.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, []);

  const known = view.width > 0;
  useEffect(() => {
    const el = strip.current;
    if (!el || !known) return;
    const left = Math.max(0, (look.page - 1) * step - step * 0.5);
    const near = Math.abs(left - el.scrollLeft) < step * 14 && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left, behavior: near ? "smooth" : "auto" });
  }, [look, step, known]);

  const first = Math.max(1, Math.floor(view.left / step) + 1 - SPARE);
  const last = Math.min(book.pages, Math.ceil((view.left + view.width) / step) + SPARE);
  const shown = known ? Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i) : [];
  if (known && (active < first || active > last)) shown.push(active);

  // While the last page is still open, the pages up to the pointer rise to show what a tap would take.
  const until = open && range && hover !== null && hover > range.from ? Math.min(hover, range.from + MAX_PAGES - 1) : range?.to;
  const inside = (page: number) => range !== null && until !== undefined && page >= range.from && page <= until;
  const middle = Math.min(book.pages, Math.max(1, Math.round((view.left + view.width / 2) / step + 0.5)));
  const fits = book.pages * step - GAP <= view.width;

  const keys = (e: KeyboardEvent) => {
    const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, PageDown: 10, PageUp: -10, Home: -book.pages, End: book.pages };
    const by = moves[e.key];
    if (!by) return;
    e.preventDefault();
    const page = Math.min(book.pages, Math.max(1, active + by));
    setActive(page);
    setHover(page);
    requestAnimationFrame(() => strip.current?.querySelector<HTMLElement>(`[data-page="${page}"]`)?.focus());
  };

  return (
    <div className={s.stripWrap} style={{ "--wide": `${wide}px`, "--tall": `${Math.round(wide * book.shape)}px` } as CSSProperties}>
      <div ref={strip} className={s.strip} role="group" aria-label="Pages of the book" onKeyDown={onTap && keys} onPointerLeave={() => setHover(null)}>
        <div className={s.stripPages} style={{ width: book.pages * step - GAP }}>
          {shown.map((page) => {
            const face = <><PageFace number={page} load={book.face} skip={book.skip} /><span className={s.folio}>{page}</span></>;
            const place = { left: (page - 1) * step };
            if (!onTap) return <span key={page} className={s.page} data-in style={place}>{face}</span>;
            return (
              <button
                key={page} type="button" className={s.page} data-page={page} data-in={inside(page)} data-dim={range !== null && !inside(page)}
                aria-pressed={inside(page)} aria-label={`Page ${page}`} tabIndex={page === active ? 0 : -1} style={place}
                onPointerEnter={(e) => e.pointerType === "mouse" && setHover(page)}
                onFocus={() => setActive(page)}
                onClick={() => onTap(page)}
              >
                {face}
              </button>
            );
          })}
          {onTap && range && until !== undefined && (
            <span className={s.span} data-open={open} style={{ left: (range.from - 1) * step, width: (until - range.from + 1) * step - GAP }} />
          )}
        </div>
      </div>
      {!fits && known && (
        <div className={s.edge}>
          {range && range.to - range.from + 1 < book.pages && <span className={s.edgeSpan} style={{ left: `${((range.from - 1) / book.pages) * 100}%`, width: `${((range.to - range.from + 1) / book.pages) * 100}%` }} />}
          <input
            type="range" min={1} max={book.pages} value={middle} aria-label="Move through the book" aria-valuetext={`Page ${middle}`}
            onChange={(e) => strip.current?.scrollTo({ left: (Number(e.target.value) - 0.5) * step - view.width / 2 })}
          />
        </div>
      )}
    </div>
  );
}
