"use client";

import { useEffect, useMemo, useState, type KeyboardEvent, type MouseEvent } from "react";
import { plain, type Cell, type LaidBlock } from "@/lib/client/pageLayout";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { asStored, typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { PageBlocks } from "./PageBlocks";
import { PassageNote } from "./PassageNote";

const MAX_QUOTE = 600;

interface Props { book: BookGraph; reader: Reader; state: ReaderState }

const flat = (text: string) => asStored(text).replace(/\s+/g, " ").trim();

/** The open book: one part at a time, or the whole chapter. */
export function ChapterText({ book, reader, state }: Props) {
  const t = state.words;
  const { parts } = reader;
  const at = parts.findIndex((p) => p.topic.id === state.part);
  const part = at < 0 ? null : parts[at];
  // The whole chapter shares no blocks between parts, so it is laid out from the first block to the last.
  const blocks = useMemo(() => part?.blocks ?? [...new Set(parts.flatMap((p) => p.blocks))], [part, parts]);
  const pages = useMemo(() => {
    const out: { page: number; blocks: LaidBlock[] }[] = [];
    for (const block of blocks) {
      const last = out[out.length - 1];
      if (last?.page === block.page) last.blocks.push(block);
      else out.push({ page: block.page, blocks: [block] });
    }
    return out;
  }, [blocks]);
  const order = useMemo(() => blocks.flatMap((b) => b.rows.flat().flatMap((c) => c.sentences.map((_, i) => `${c.key}/${i}`))), [blocks]);
  // One sentence at a time takes the Tab stop; arrows move between them.
  const [stop, setStop] = useState(order[0] ?? "");

  const quote = state.note?.quote;
  useEffect(() => reader.focusOnChoice(), [reader, quote]);

  const pick = (cell: string, words: string) => {
    const text = flat(words).slice(0, MAX_QUOTE);
    if (text.length > 1) reader.dispatch({ type: "note", note: { paragraph: cell, quote: text } });
  };
  const sentenceAt = (target: EventTarget) => (target instanceof Element ? target.closest<HTMLElement>("[data-sentence]") : null);
  const cellOf = (el: HTMLElement) => (el.dataset.sentence ?? "").split("/")[0];

  const clicked = (e: MouseEvent) => {
    const sentence = sentenceAt(e.target);
    if (!sentence) return;
    const selection = window.getSelection();
    const dragged = selection && !selection.isCollapsed ? selection.toString() : "";
    if (!dragged) setStop(sentence.dataset.sentence ?? stop);
    pick(cellOf(sentence), dragged || (sentence.textContent ?? ""));
  };
  const pressed = (e: KeyboardEvent<HTMLElement>) => {
    const sentence = sentenceAt(e.target);
    if (!sentence) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      return pick(cellOf(sentence), sentence.textContent ?? "");
    }
    const move = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const next = move && order[order.indexOf(sentence.dataset.sentence ?? "") + move];
    if (!next) return;
    e.preventDefault();
    setStop(next);
    e.currentTarget.querySelector<HTMLElement>(`[data-sentence="${next}"]`)?.focus();
  };

  const cell = ({ key, sentences }: Cell) =>
    sentences.map((s, i) => {
      const id = `${key}/${i}`;
      const chosen = state.note?.paragraph === key && (flat(s).includes(state.note.quote) || state.note.quote.includes(flat(s)));
      return (
        <span key={id} role="button" className="sentence" data-part data-sentence={id} data-chosen={chosen} tabIndex={id === stop ? 0 : -1}>{typeset(s)}</span>
      );
    });
  const noteAfter = (block: LaidBlock) => {
    const { note } = state;
    const mine = note && block.rows.flat().find((c) => c.key === note.paragraph);
    return mine && <PassageNote key={note.quote} book={book} reader={reader} state={state} note={note} text={mine.sentences.join("")} />;
  };

  const first = blocks[0];
  const name = part?.topic.fromBook ? part.topic.title : null;
  const repeated = name !== null && blocks.slice(0, 3).some((b) => b.kind === "heading" && plain(b.rows[0][0].sentences[0]) === plain(name));
  return (
    <article className="page" data-page>
      <header className="page-head">
        <p className="quiet">{part ? `${t.partOf(at + 1, parts.length)}, ${t.minutes(part.minutes)}` : t.tapHint}</p>
        {part && at === 0 && state.live && <p className="quiet">{t.tapHint}</p>}
        {part ? name && !repeated && <h1 lang={book.language}>{name}</h1> : <h1 lang={book.language}>{book.title}</h1>}
      </header>
      <div className="chapter-text" lang={book.language} data-focus-root ref={(el) => reader.placeChapter(el)} onClick={clicked} onKeyDown={pressed}>
        {pages.map(({ page, blocks: own }) => (
          <section
            key={page} aria-label={t.pageLong(page)} data-page-number={page}
            ref={(el) => {
              if (!el) return;
              reader.pages.set(page, el);
              return () => void reader.pages.delete(page);
            }}
          >
            {(pages.length > 1 || page !== first?.page || part) && <p className="page-number" aria-hidden="true">{page}</p>}
            <PageBlocks blocks={own} cell={cell} after={noteAfter} />
          </section>
        ))}
      </div>
      <footer className="page-end">
        {part ? (
          <button type="button" className="press" onClick={() => reader.ask(part.topic.id, true)}>{t.sayBack}</button>
        ) : (
          <button type="button" className="press" onClick={reader.askEverything}>{t.closeAndSay}</button>
        )}
      </footer>
    </article>
  );
}
