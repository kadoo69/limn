"use client";

import { useCallback, useRef, useState } from "react";
import { langOfText } from "@/lib/client/levels";
import { plain } from "@/lib/client/pageLayout";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { gistOf } from "@/lib/client/readOn";
import type { BookGraph } from "@/lib/types";
import { CutEdge } from "./CutEdge";
import { Dive } from "./Dive";
import { PlayIcon } from "./icons";
import { MoreWays } from "./MoreWays";
import { AsYouSaid } from "./ReadAgain";
import { ListenHere } from "./ReadingBar";
import { SkipAhead } from "./SkipAhead";

/** The page on the left. It is cut open on the place the book is about, and under the opening stand the part, its title and one sentence on what it is about. */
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
    // The page under the slip can be used again only after it has been drawn.
    requestAnimationFrame(() => way.current?.focus({ preventScroll: true }));
  }, []);
  const gist = gistOf(book, reader.stopsHere());
  return (
    <header className="facing">
      <div className="facing-in" data-diving={away}>
        <div className="facing-hole" aria-hidden="true" />
        <div className="facing-rest" inert={away || more}>
          <CutEdge />
          <div className="page-head">
            <p className="quiet">{part ? `${t.partOf(at + 1, parts.length)}, ${t.minutes(part.minutes)}` : book.author}</p>
            <h1 lang={book.language} data-repeated={repeated}>{part ? part.topic.title : book.title}</h1>
            {gist && <p className="facing-gist" lang={langOfText(gist.keyMechanism, book.language)}>{gist.keyMechanism}</p>}
          </div>
          {reader.cameBack && <AsYouSaid words={t} />}
          {state.aloud && <ListenHere reader={reader} state={state} />}
          <div className="facing-ways">
            {!state.aloud && state.live && <button type="button" className="link facing-read" onClick={() => void reader.readAloud()}><PlayIcon />{t.readToMe}</button>}
            <button type="button" ref={way} className="link facing-more" aria-expanded={more} onClick={() => setAsked(!more)}>{t.more}</button>
          </div>
        </div>
        {more && <MoreWays book={book} reader={reader} state={state} close={close} />}
        <Dive book={book} reader={reader} state={state} />
        <SkipAhead book={book} reader={reader} state={state} />
      </div>
    </header>
  );
}
