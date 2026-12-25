"use client";

import { useEffect, useRef, useSyncExternalStore, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { takeDown } from "@/lib/client/taken";
import { calledOut, onCall } from "./home/called";
import { still } from "./home/still";

/** One book's place in the row. When its line is the answer, the book comes forward by itself. */
export function Stand({ bookId, style, children }: { bookId: string; style: CSSProperties; children: ReactNode }) {
  const place = useRef<HTMLLIElement>(null);
  const out = useSyncExternalStore(onCall, () => calledOut(bookId), () => undefined);

  // On a phone the row is wider than the screen, so it slides along to the book that spoke.
  useEffect(() => {
    const row = place.current?.parentElement;
    if (out !== "answer" || !place.current || !row || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: place.current.offsetLeft - row.clientWidth * 0.24, behavior: still() ? "auto" : "smooth" });
  }, [out]);

  // The book that is taken arrives on its own page from here.
  const take = (e: MouseEvent) => {
    const volume = place.current?.querySelector<HTMLElement>("[data-turn]")?.parentElement;
    if (volume && !e.metaKey && !e.ctrlKey && !e.shiftKey) takeDown(bookId, volume);
  };
  return <li ref={place} data-out={out} style={style} onClickCapture={take}>{children}</li>;
}