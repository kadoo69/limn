"use client";

import { useEffect, useRef } from "react";
import type { BookGraph } from "@/lib/types";
import { twoLines } from "./Cover";
import { bindingOf, thicknessOf } from "./home/bindings";
import { still } from "./home/ink";
import { Volume } from "./Volume";
import v from "./Volume.module.css";
import weave from "./weave.webp";

/** Degrees the book turns, at most, to follow the pointer. */
const LEAN = 6;

/** The book just taken off the shelf. It turns its cover to you as it arrives, then leans a little after the pointer. */
export function HeldBook({ book, onOpen }: { book: BookGraph; onOpen?: () => void }) {
  const held = useRef<HTMLSpanElement>(null);
  const { tall, back = book.title, by = book.author?.split(" ").at(-1) ?? "" } = bindingOf(book.id);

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
