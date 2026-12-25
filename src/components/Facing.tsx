"use client";

import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { firstPress } from "@/lib/client/firstPress";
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
import { StorySoFar } from "./story/StorySoFar";
import { useTold } from "./story/useTold";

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
  const told = useTold(reader, t);
  const name = part && told.named(part);
  /** A name the reader has not come to yet is only a number, and that need not be said twice. */
  const unnamed = part !== null && name !== part.topic.title;
  const before = told.recaps.filter((one) => part !== null && parts.indexOf(one.part) < at);
  const soFar = state.soFar && !away;
  const way = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setAsked(false);
    // The page under the slip can be used again only after it has been drawn.
    requestAnimationFrame(() => way.current?.focus({ preventScroll: true }));
  }, []);
  const gist = told.story ? null : gistOf(book, reader.stopsHere());
  const knows = useSyncExternalStore(firstPress.subscribe, firstPress.get, firstPress.getOnServer);
  const recap = reader.cameBack ? before.at(-1)?.recap : undefined;
  return (
    <header className="facing">
      <div className="facing-in" data-diving={away}>
        <div className="facing-hole" aria-hidden="true" />
        <div className="facing-rest" inert={away || more || soFar}>
          <CutEdge />
          <div className="page-head">
            <p className="quiet">{part ? `${unnamed ? book.title : t.partOf(at + 1, parts.length)}, ${t.minutes(part.minutes)}` : book.author}</p>
            <h1 lang={book.language} data-repeated={repeated}>{name ?? book.title}</h1>
            {gist && <p className="facing-gist" lang={langOfText(gist.keyMechanism, book.language)}>{gist.keyMechanism}</p>}
            {recap && <><p className="quiet facing-was">{t.whereWeWere}</p><p className="facing-gist" lang={langOfText(recap, book.language)}>{recap}</p></>}
          </div>
          {state.visiting && <button type="button" className="link facing-back" onClick={reader.comeBack}>{t.boredBack}</button>}
          {reader.cameBack && <AsYouSaid words={t} />}
          {state.aloud && <ListenHere reader={reader} state={state} />}
          {!knows && !state.aloud && <p className="facing-tip" lang={t.lang}>{t.pressTip.map((words, i) => (i % 2 ? <b key={i}>{words}</b> : words))}</p>}
          <div className="facing-ways">
            {!state.aloud && state.live && <button type="button" className="link facing-read" data-tour="listen" onClick={() => void reader.readAloud()}><PlayIcon />{t.readToMe}</button>}
            {told.some && <button type="button" className="link" data-tour="so-far" aria-expanded={soFar} onClick={() => reader.dispatch({ type: "so-far", open: true })}>{t.soFar}</button>}
            <button type="button" ref={way} className="link facing-more" data-tour="more" aria-expanded={more} onClick={() => setAsked(!more)}>{t.more}</button>
          </div>
        </div>
        {more && <MoreWays book={book} reader={reader} state={state} close={close} />}
        {soFar && <StorySoFar book={book} reader={reader} state={state} />}
        <Dive book={book} reader={reader} state={state} />
        <SkipAhead book={book} reader={reader} state={state} />
      </div>
    </header>
  );
}
