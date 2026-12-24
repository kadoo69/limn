"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { ExampleAnswer } from "@/lib/client/chapter";
import { levelOf } from "@/lib/client/levels";
import { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph } from "@/lib/types";
import { AskScreen } from "./AskScreen";
import { ChapterText } from "./ChapterText";
import { Companion } from "./Companion";
import { ConceptMap } from "./ConceptMap";
import { Contents, TopicList } from "./Contents";
import { clothOf } from "./Cover";
import { IdeaDetail } from "./IdeaDetail";
import { LiveInkCursor } from "./LiveInkCursor";
import { ReaderHeader } from "./ReaderHeader";
import { ReadingBar } from "./ReadingBar";
import { FinishHead, FinishRest } from "./Receipt";
import { useQuiet } from "./useQuiet";

const NONE: ExampleAnswer[] = [];

export function ReaderScreen({ book, examples = NONE }: { book: BookGraph; examples?: ExampleAnswer[] }) {
  const [reader] = useState(() => new Reader(book, false, clothOf(book.id).cloth));
  const state = useSyncExternalStore(reader.subscribe, reader.getState, reader.getState);
  useEffect(() => reader.mount(), [reader]);
  const { phase, session, words } = state;
  const open = phase === "recall" && (state.passageId !== null || state.openPage !== null);
  const quiet = useQuiet((phase === "reading" && !state.note) || state.busy === "listening");
  // Marks beside the list step aside while the book is open over it.
  useEffect(() => reader.pen.refresh(), [reader, open]);

  // The control that was pressed is gone with its screen, so the keyboard starts again at the top of the new one.
  const place = phase === "reading" ? `part-${state.part}` : phase;
  const main = useRef<HTMLElement>(null);
  const shown = useRef(place);
  useEffect(() => {
    if (shown.current !== place) main.current?.focus({ preventScroll: true });
    shown.current = place;
  }, [place]);

  const total = book.nodes.reduce((sum, n) => sum + levelOf(session, n.id), 0);
  const filled = book.nodes.length > 0 ? total / (book.nodes.length * 5) : 0;
  // The morning arrives as the chapter is remembered: almost no glow while reading, more with every point.
  const dawn = phase === "reading" ? 0.06 : phase === "contents" ? 0.5 : phase === "finish" ? 0.3 + 0.3 * filled : 0.16 + 0.4 * filled;

  return (
    <div
      className="reader" lang={words.lang} data-phase={phase} data-busy={state.busy} data-open={open} data-quiet={quiet} data-text-size={state.textSize}
      style={{ "--dawn": dawn } as CSSProperties}
    >
      <div className="dawn" aria-hidden="true" />
      <ReaderHeader book={book} reader={reader} state={state} />
      {/* Keyed by part, so turning to the next one starts at its first line. */}
      <main className="desk" key={place} ref={main} tabIndex={-1}>
        {phase === "contents" && (
          <>
            <Contents book={book} reader={reader} state={state} />
            <MapView book={book} reader={reader} state={state} />
          </>
        )}
        {phase === "reading" && (
          <>
            <ChapterText book={book} reader={reader} state={state} />
            <Companion book={book} reader={reader} state={state} />
            <ReadingBar reader={reader} state={state} />
          </>
        )}
        {phase === "recall" && <AskScreen book={book} reader={reader} state={state} examples={examples} />}
        {phase === "finish" && session && (
          <>
            <FinishHead book={book} reader={reader} state={state} session={session} />
            <TopicList book={book} reader={reader} state={state} session={session} />
            <FinishRest book={book} reader={reader} state={state} session={session} />
          </>
        )}
      </main>
      <LiveInkCursor pen={reader.pen} />
    </div>
  );
}

/** How the ideas rest on each other. Only where a person checked the links, and only when asked for. */
function MapView({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  if (!reader.hasMap) return null;
  const open = state.view === "map";
  const known = { ...state, session: state.saved ?? state.session };
  return (
    <section className="map-view" aria-label={state.words.mapLabel} data-pen-area>
      <button type="button" className="link" aria-expanded={open} onClick={() => reader.dispatch({ type: "view", view: open ? "list" : "map" })}>
        {state.words.mapLabel}
      </button>
      {open && <ConceptMap book={book} reader={reader} state={known} />}
      {open && state.cardId && <IdeaDetail key={state.cardId} book={book} reader={reader} state={known} nodeId={state.cardId} />}
    </section>
  );
}
