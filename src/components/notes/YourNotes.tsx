"use client";

import { langOfText } from "@/lib/client/levels";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { opening, placeOfSticky, TINTS } from "@/lib/client/stickies";
import type { BookGraph } from "@/lib/types";
import { hand } from "../home/hand";
import s from "./Notes.module.css";

/** About three lines. */
const CLOSED = 46;

/** Every note the reader has stuck in this book, side by side. Each opens the page at its line. */
export function YourNotes({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  const t = state.words;
  if (state.stickies.length === 0) return null;
  return (
    <section className={`${s.yours} ${hand}`} aria-labelledby="your-notes">
      <h2 id="your-notes">{t.yourNotes}</h2>
      <ul>
        {state.stickies.map((sticky) => {
          const page = t.page(placeOfSticky(reader.parts, sticky)?.page ?? 1);
          return (
            <li key={sticky.id} data-tint={TINTS[sticky.tint]}>
              <i className={s.shadow} />
              <button type="button" aria-label={t.openNote(sticky.text, page)} onClick={() => reader.openSticky(sticky.id)}>
                <span className={s.hand} lang={langOfText(sticky.text, book.language)}>{opening(sticky.text, CLOSED)}</span>
                <small>{page}</small>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
