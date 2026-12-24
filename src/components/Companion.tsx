"use client";

import { useEffect, useState } from "react";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph } from "@/lib/types";

interface Props { book: BookGraph; reader: Reader; state: ReaderState }

/** Beside the page: what the reader is about to be asked, or the questions this page answers. */
export function Companion({ book, reader, state }: Props) {
  const t = state.words;
  const [page, setPage] = useState(0);
  useEffect(() => {
    const seen = new Map<Element, boolean>();
    const watcher = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) seen.set(entry.target, entry.isIntersecting);
        const at = [...seen].filter(([, on]) => on).map(([el]) => Number(el.getAttribute("data-page-number")));
        if (at.length > 0) setPage(Math.min(...at));
      },
      { rootMargin: "-25% 0px -55%" },
    );
    for (const el of document.querySelectorAll("[data-page-number]")) watcher.observe(el);
    return () => watcher.disconnect();
  }, [state.part]);

  const sitting = state.part !== null;
  const parts = sitting
    ? reader.parts.filter((p) => p.topic.id === state.part)
    : reader.parts.filter((p) => p.blocks.some((b) => b.page === (page || book.pages[0]?.page)));
  return (
    <aside className="companion" aria-label={sitting ? t.willAsk : t.onThisPage}>
      <h2>{sitting ? t.willAsk : t.onThisPage}</h2>
      <ul>
        {parts.map(({ topic }) => (
          <li key={topic.id}>
            <p lang={book.language}>{topic.question}</p>
            {!sitting && <button type="button" className="link" onClick={() => reader.ask(topic.id, false)}>{t.askThis}</button>}
          </li>
        ))}
      </ul>
    </aside>
  );
}
