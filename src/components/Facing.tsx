"use client";

import { plain } from "@/lib/client/pageLayout";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph } from "@/lib/types";
import { Dive } from "./Dive";
import { SkipAhead } from "./SkipAhead";
import { DiveIcon, PlayIcon } from "./icons";
import { CutEdge, PaperScene } from "./PaperScene";

/** More names than this would crowd the page. */
const FEW = 6;

/** The page on the left: the chapter's picture, the name of the part, and the ways into it. It stays while the text moves. */
export function Facing({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  const t = state.words;
  const { parts } = reader;
  const at = parts.findIndex((p) => p.topic.id === state.part);
  const part = at < 0 ? null : parts[at];
  // On a phone this page stands right above the text, where a name printed twice would show.
  const repeated = part !== null && part.blocks.slice(0, 3).some((b) => b.kind === "heading" && plain(b.rows[0][0].sentences[0]) === plain(part.topic.title));
  const away = state.dive !== null || state.skip !== null;
  // How far into the picture the reader is. Each line of the dive goes one step further.
  const deep = state.dive ? (state.dive.over ? 1 : 0.4 + (0.6 * state.dive.at) / state.dive.stops.length) : state.skip ? (state.skip.over ? 0.2 : 0.5) : 0;
  return (
    <header className="facing">
      <div className="facing-in" data-diving={away}>
        <PaperScene bookId={book.id} deep={deep} />
        <div className="facing-rest" inert={away}>
          <CutEdge />
          <div className="page-head">
            <p className="quiet">{part ? `${t.partOf(at + 1, parts.length)}, ${t.minutes(part.minutes)}` : book.author}</p>
            <h1 lang={book.language} data-repeated={repeated}>{part ? part.topic.title : book.title}</h1>
            {!state.aloud && reader.stopsHere().length > 0 && <button type="button" className="facing-dive" onClick={() => void reader.dive()}><DiveIcon />{t.dive}</button>}
            <div className="facing-ways">
              {!state.aloud && state.live && <button type="button" className="link facing-read" onClick={() => void reader.readAloud()}><PlayIcon />{t.readToMe}</button>}
              <button type="button" className="link facing-bored" onClick={() => void reader.skipAhead()}>{t.bored}</button>
            </div>
            {state.live && <p className="quiet facing-hint">{t.tapHint}</p>}
          </div>
          {part && parts.length > 1 && parts.length <= FEW && (
            <ol className="facing-parts" aria-label={t.parts}>
              {parts.map(({ topic }) => (
                <li key={topic.id}><button type="button" lang={book.language} aria-current={topic.id === state.part ? "page" : undefined} onClick={() => topic.id !== state.part && reader.read(topic.id)}>{topic.title}</button></li>
              ))}
            </ol>
          )}
        </div>
        <Dive book={book} reader={reader} state={state} />
        <SkipAhead book={book} reader={reader} state={state} />
      </div>
    </header>
  );
}
