"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { cameFrom } from "@/lib/client/taken";
import type { BookGraph } from "@/lib/types";
import { twoLines } from "./Cover";
import { bindingOf, thicknessOf } from "./home/bindings";
import { still } from "./home/still";
import { Volume } from "./Volume";
import v from "./Volume.module.css";
import weave from "./weave.webp";

/** Degrees the book turns, at most, to follow the pointer. */
const LEAN = 6;

/** The book just taken off the shelf. It turns its cover to you as it arrives, then leans a little after the pointer. */
export function HeldBook({ book, onOpen }: { book: BookGraph; onOpen?: () => void }) {
  const held = useRef<HTMLSpanElement>(null);
  const { tall, back = book.title, by = book.author?.split(" ").at(-1) ?? "" } = bindingOf(book.id);

  // From the shelf it comes by itself: it starts where it stood there, as large and as far turned as it was.
  useLayoutEffect(() => {
    const el = held.current;
    const from = cameFrom(book.id);
    const volume = el?.querySelector("[data-turn]")?.parentElement;
    if (!el || !from || !volume || still()) return;
    const now = volume.getBoundingClientRect();
    const foot = [now.left - el.getBoundingClientRect().left, now.bottom - el.getBoundingClientRect().top].map((v) => `${v}px`).join(" ");
    el.style.setProperty("--came", `${from.turned.toFixed(1)}deg`);
    el.animate(
      [{ transformOrigin: foot, transform: `translate(${from.left - now.left}px, ${from.bottom - now.bottom}px) scale(${from.height / now.height})` }, { transformOrigin: foot, transform: "none" }],
      { duration: 1150, easing: "cubic-bezier(0.3, 0.1, 0.14, 1)", fill: "backwards" },
    );
  }, [book.id]);

  useEffect(() => {
    if (still() || !matchMedia("(hover: hover)").matches) return;
    const follow = (e: PointerEvent) => held.current?.style.setProperty("--lean", `${((0.5 - e.clientX / innerWidth) * 2 * LEAN).toFixed(1)}deg`);
    addEventListener("pointermove", follow, { passive: true });
    return () => removeEventListener("pointermove", follow);
  }, []);

  // The button beside it says the same thing in words, so the book itself is only a larger place to press.
  return (
    <span ref={held} className={`held-book ${v.held}`} data-book data-opens={Boolean(onOpen)} aria-hidden="true" onClick={onOpen}>
      <Volume tall={tall} thick={thicknessOf(book)} back={back} by={by} bookId={book.id} title={twoLines(book.title)} author={book.author ?? ""} lang={book.language} weave={weave.src} />
    </span>
  );
}