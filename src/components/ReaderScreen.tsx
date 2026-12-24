"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { ExampleAnswer } from "@/lib/client/chapter";
import { levelOf } from "@/lib/client/levels";
import { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph } from "@/lib/types";
import { AskScreen } from "./AskScreen";
import { ChapterText } from "./ChapterText";
import { ConceptMap } from "./ConceptMap";
import { Contents, TopicList } from "./Contents";
import { clothOf } from "./Cover";
import { IdeaDetail } from "./IdeaDetail";
import { LampLight } from "./LampLight";
import { LiveInkCursor } from "./LiveInkCursor";
import { ReaderHeader } from "./ReaderHeader";
import { ReadingBar } from "./ReadingBar";
import { Facing } from "./Facing";
import { Morning } from "./Morning";
import { FinishHead, FinishRest } from "./Receipt";
import { useQuiet } from "./useQuiet";

const NONE: ExampleAnswer[] = [];

export function ReaderScreen({ book, examples = NONE }: { book: BookGraph; examples?: ExampleAnswer[] }) {
  const [reader] = useState(() => new Reader(book, false, clothOf(book.id).cloth));
  const state = useSyncExternalStore(reader.subscribe, reader.getState, reader.getState);
  useEffect(() => reader.mount(), [reader]);
  const { phase, session, words } = state;
  const open = phase === "recall" && (state.passageId !== null || state.openPage !== null);
  const quiet = useQuiet((phase === "reading" && !state.note && state.aloud !== "paused") || state.busy === "listening");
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

  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (phase !== "reading") return;
    let kept = 0;
    const look = () => {
      clearTimeout(kept);
      kept = window.setTimeout(reader.keepStop, 400);
      const all = document.documentElement.scrollHeight - window.innerHeight;
      root.current?.style.setProperty("--through", String(all > 0 ? Math.min(1, Math.max(0, window.scrollY / all)) : 0));
    };
    look();
    window.addEventListener("scroll", look, { passive: true });
    return () => {
      clearTimeout(kept);
      window.removeEventListener("scroll", look);
    };
  }, [phase, state.part, reader]);

  const total = book.nodes.reduce((sum, n) => sum + levelOf(session, n.id), 0);
  const filled = book.nodes.length > 0 ? total / (book.nodes.length * 5) : 0;
  // The morning arrives as the chapter is remembered. While reading it rises with the page, from first light at the top to full morning at the end.
  const dawn = phase === "reading" ? "calc(0.1 + 0.62 * var(--through, 0))" : phase === "contents" ? 0.5 : phase === "finish" ? 0.3 + 0.3 * filled : 0.16 + 0.4 * filled;

  return (
    <div
      ref={root} className="reader" lang={words.lang} data-aloud={state.aloud ?? undefined} data-dive={(state.dive && !state.dive.over) || (state.skip && !state.skip.over) ? "" : undefined} data-phase={phase} data-busy={state.busy} data-open={open} data-quiet={quiet} data-text-size={state.textSize}
      style={{ "--dawn": dawn, "--cloth": clothOf(book.id).cloth, "--cloth-deep": clothOf(book.id).deep } as CSSProperties}
    >
      <div className="dawn" aria-hidden="true" />
      {phase === "reading" && <Morning />}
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
            <div className="open-book">
              <Facing book={book} reader={reader} state={state} />
              <ChapterText book={book} reader={reader} state={state} />
            </div>
            <div className="depth" aria-hidden="true" />
            <LampLight aloud={state.aloud === "reading"} />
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
