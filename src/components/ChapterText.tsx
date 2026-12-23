"use client";

import { Fragment, useMemo, useState, type KeyboardEvent, type MouseEvent } from "react";
import { chapterPages } from "@/lib/client/chapter";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { asStored, typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { PassageNote } from "./PassageNote";
import { ResumeOffer } from "./ResumeOffer";

const MAX_QUOTE = 600;

export function ChapterText({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  const pages = useMemo(() => chapterPages(book), [book]);
  const order = useMemo(() => pages.flatMap((p) => p.paragraphs.flatMap((g) => g.sentences.map((_, i) => `${g.key}/${i}`))), [pages]);
  // One sentence at a time takes the Tab stop; arrows move between them.
  const [stop, setStop] = useState(order[0] ?? "");

  // Some chapter names are a whole sentence. Those read better under the title than as one.
  const heading = book.chapter && book.chapter.length <= 48 ? book.chapter : book.title;

  const pick = (paragraph: string, quote: string) => {
    const text = asStored(quote).replace(/\s+/g, " ").trim().slice(0, MAX_QUOTE);
    if (text.length > 1) reader.dispatch({ type: "note", note: { paragraph, quote: text } });
  };

  const clicked = (e: MouseEvent, paragraph: string) => {
    const selection = window.getSelection();
    const dragged = selection && !selection.isCollapsed ? selection.toString() : "";
    const sentence = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-sentence]") : null;
    if (dragged) return pick(paragraph, dragged);
    if (!sentence) return;
    setStop(sentence.dataset.sentence ?? stop);
    pick(paragraph, sentence.textContent ?? "");
  };

  const pressed = (e: KeyboardEvent, paragraph: string) => {
    const sentence = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>("[data-sentence]") : null;
    if (!sentence) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      return pick(paragraph, sentence.textContent ?? "");
    }
    const move = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const next = move && order[order.indexOf(sentence.dataset.sentence ?? "") + move];
    if (!next) return;
    e.preventDefault();
    setStop(next);
    e.currentTarget.closest(".chapter-text")?.querySelector<HTMLElement>(`[data-sentence="${next}"]`)?.focus();
  };

  return (
    <article className="chapter">
      <header className="chapter-head">
        <h1 lang={book.language}>{heading}</h1>
        <p className="byline" lang={book.language}>{[heading === book.title ? book.chapter : null, book.author, book.year].filter(Boolean).join(", ")}</p>
        <p className="quiet">Tap or select a sentence to ask about it.</p>
      </header>
      <ResumeOffer reader={reader} state={state} />
      <div
        className="chapter-text"
        lang={book.language}
        ref={(el) => reader.placeChapter(el)}
      >
        {pages.map(({ page, paragraphs }) => (
          <section
            key={page}
            aria-label={`Page ${page}`}
            ref={(el) => {
              if (!el) return;
              reader.pages.set(page, el);
              return () => void reader.pages.delete(page);
            }}
          >
            {pages.length > 1 && <p className="page-number" aria-hidden="true">{page}</p>}
            {paragraphs.map(({ key, sentences }) => (
              <Fragment key={key}>
                <p data-block onClick={(e) => clicked(e, key)} onKeyDown={(e) => pressed(e, key)}>
                  {sentences.map((s, i) => {
                    const id = `${key}/${i}`;
                    const chosen = state.note?.paragraph === key && asStored(s).replace(/\s+/g, " ").includes(state.note.quote);
                    return (
                      <span key={id} role="button" className="sentence" data-sentence={id} data-chosen={chosen} tabIndex={id === stop ? 0 : -1}>{typeset(s)}</span>
                    );
                  })}
                </p>
                {state.note?.paragraph === key && (
                  <PassageNote key={state.note.quote} book={book} reader={reader} state={state} note={state.note} text={sentences.join("")} />
                )}
              </Fragment>
            ))}
          </section>
        ))}
      </div>
      <footer className="chapter-end">
        <button type="button" className="link onward" onClick={() => reader.closeBook()}>Close the book, and say what you remember</button>
        {book.sourceNote && <p className="quiet">{book.sourceNote}</p>}
        <p className="quiet">Concept map by {book.mapAuthor}. Every idea is tied to a sentence in this text.</p>
      </footer>
    </article>
  );
}
