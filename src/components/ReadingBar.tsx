"use client";

import { useEffect, useState } from "react";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";

/** Phones only, once the page has moved: closing the book is always in reach. It steps aside at the end, where the page offers the same. */
export function ReadingBar({ reader, state }: { reader: Reader; state: ReaderState }) {
  const t = state.words;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const look = () => {
      const end = document.querySelector(".page-end")?.getBoundingClientRect().top ?? 0;
      setShown(window.scrollY > 240 && end > window.innerHeight);
    };
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, []);
  const { part } = state;
  return (
    <div className="reading-bar" data-dock={shown ? "" : undefined} data-shown={shown} inert={!shown}>
      <button type="button" className="press" onClick={() => (part ? reader.ask(part, true) : reader.askEverything())}>{t.sayBack}</button>
    </div>
  );
}
