"use client";

import { useCallback, useRef, useState } from "react";
import { plain } from "@/lib/client/pageLayout";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph } from "@/lib/types";
import { CutEdge } from "./CutEdge";
import { Dive } from "./Dive";
import { DiveIcon, MoreIcon, PlayIcon } from "./icons";
import { MoreWays } from "./MoreWays";
import { ListenHere } from "./ReadingBar";
import { SkipAhead } from "./SkipAhead";

/** The page on the left. It is cut open on the place the book is about, and under the opening stand the part, its title and one thing to do. */
export function Facing({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  const t = state.words;
  const { parts } = reader;
  const at = parts.findIndex((p) => p.topic.id === state.part);
  const part = at < 0 ? null : parts[at];
  // On a phone this page stands right above the text, where a name printed twice would show.
  const repeated = part !== null && part.blocks.slice(0, 3).some((b) => b.kind === "heading" && plain(b.rows[0][0].sentences[0]) === plain(part.topic.title));
  const away = state.dive !== null || state.skip !== null;
  const [asked, setAsked] = useState(false);
  const more = asked && !away;
  const way = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setAsked(false);
    way.current?.focus({ preventScroll: true });
  }, []);
  const deep = reader.stopsHere().length > 0;
  return (
    <header className="facing">
      <div className="facing-in" data-diving={away} data-more={more}>
        <div className="facing-hole" aria-hidden="true" />
        <div className="facing-rest" inert={away || more}>
          <CutEdge />
          <div className="page-head">
            <p className="quiet">{part ? `${t.partOf(at + 1, parts.length)}, ${t.minutes(part.minutes)}` : book.author}</p>
            <h1 lang={book.language} data-repeated={repeated}>{part ? part.topic.title : book.title}</h1>
          </div>
          {state.aloud && <ListenHere reader={reader} state={state} />}
          <div className="facing-ways">
            {!state.aloud && deep && <button type="button" className="facing-dive" onClick={() => void reader.dive()}><DiveIcon />{t.dive}</button>}
            {!state.aloud && !deep && state.live && <button type="button" className="facing-dive" onClick={() => void reader.readAloud()}><PlayIcon />{t.readToMe}</button>}
            <button type="button" ref={way} className="facing-more" aria-expanded={more} onClick={() => setAsked(!more)}><MoreIcon />{t.more}</button>
          </div>
        </div>
        {more && <MoreWays book={book} reader={reader} state={state} close={close} />}
        <Dive book={book} reader={reader} state={state} />
        <SkipAhead book={book} reader={reader} state={state} />
      </div>
    </header>
  );
}
