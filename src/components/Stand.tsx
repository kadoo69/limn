"use client";

import { useEffect, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { calledOut, onCall } from "./home/called";
import { still } from "./home/ink";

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

  return <li ref={place} data-out={out} style={style}>{children}</li>;
}
