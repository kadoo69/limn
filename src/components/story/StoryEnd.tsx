"use client";

import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { firstLinesOf } from "@/lib/client/readOn";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { Corner } from "../Corner";
import type { CompanyState } from "../together/company";
import { firstWaiting, Waiting } from "../together/Waiting";
import type { TogetherWords } from "../together/words";
import s from "./story.module.css";
import { useTold } from "./useTold";

/** Where a part of a story ends, the next one has already begun. Where the story ends, there is nothing to do. */
export function StoryEnd({ book, reader, state, shared, words }: { book: BookGraph; reader: Reader; state: ReaderState; shared: CompanyState; words: TogetherWords }) {
  const t = state.words;
  const { named } = useTold(reader, t);
  const next = reader.partAfter();
  const marked = shared.highlights.at(-1);
  if (!next) {
    return (
      <footer className="page-end">
        <div className={`page-last ${s.end}`}>
          <p>{t.theEnd}</p>
          {marked && <figure><blockquote lang={book.language}>{typeset(marked.quote)}</blockquote><figcaption>{t.youMarked}</figcaption></figure>}
        </div>
      </footer>
    );
  }
  const turn = () => reader.turnTo(next);
  const waiting = firstWaiting(next, shared);
  return (
    <footer className="page-end">
      <div className="page-last">
        <div className="end-next">
          <button type="button" className="next-page" onClick={turn}>
            <span className="next-title" lang={book.language}>{named(next)}</span>
            <span className="next-lines" lang={book.language} aria-hidden="true">{typeset(firstLinesOf(next))}</span>
            <span className="press">{t.readOn}</span>
          </button>
          {waiting && <Waiting first={waiting} words={words} onOpen={turn} />}
        </div>
        <Corner label={t.turnPage} friend={waiting && waiting.mate} onTurn={turn} />
      </div>
    </footer>
  );
}
