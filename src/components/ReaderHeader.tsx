import Link from "next/link";
import type { ReactNode } from "react";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { isStory } from "@/lib/client/story";
import type { BookGraph } from "@/lib/types";
import { PageSettings } from "./PageSettings";
import { showAround } from "./tour/asked";
import { Wordmark } from "./Wordmark";

/** The bar steps back while someone reads or talks, and returns when they move. Everything on it is a word. children: reading together. */
export function ReaderHeader({ book, reader, state, children }: { book: BookGraph; reader: Reader; state: ReaderState; children?: ReactNode }) {
  const t = state.words;
  const { phase } = state;
  return (
    <header className="bar">
      <Wordmark />
      <nav className="bar-ways">
        {phase !== "contents" && <button type="button" className="link" data-tour="contents" onClick={reader.contents}>{t.contents}</button>}
        <Link className="link bar-palace" href={`/palace/${encodeURIComponent(book.id)}`}>{t.palace}</Link>
        {phase === "contents" && <button type="button" className="link bar-palace" data-tour="around" onClick={(e) => showAround(isStory(book) ? "story" : "book", t.lang, e.currentTarget)}>{t.around}</button>}
      </nav>
      {phase !== "contents" && <span className="bar-title" lang={book.language}>{book.title}</span>}
      <div className="bar-tools">
        <PageSettings book={book} reader={reader} state={state} />
        {phase === "recall" && <button type="button" className="link" data-act="finish" onClick={reader.finish}>{t.finish}</button>}
        {children}
      </div>
    </header>
  );
}
