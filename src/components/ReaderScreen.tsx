"use client";

import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { ExampleAnswer } from "@/lib/client/chapter";
import { Reader } from "@/lib/client/reader";
import type { BookGraph } from "@/lib/types";
import { ChapterText } from "./ChapterText";
import { ConceptMap } from "./ConceptMap";
import { IdeaDetail } from "./IdeaDetail";
import { LiveInkCursor } from "./LiveInkCursor";
import { ReaderHeader } from "./ReaderHeader";
import { ReadingBar } from "./ReadingBar";
import { Receipt } from "./Receipt";
import { RecallPanel } from "./RecallPanel";

const NONE: ExampleAnswer[] = [];

export function ReaderScreen({ book, examples = NONE }: { book: BookGraph; examples?: ExampleAnswer[] }) {
  const [reader] = useState(() => new Reader(book));
  const state = useSyncExternalStore(reader.subscribe, reader.getState, reader.getState);
  useEffect(() => reader.mount(), [reader]);

  const total = book.nodes.reduce((sum, n) => sum + (state.session?.beliefs[n.id]?.level ?? 0), 0);
  const filled = book.nodes.length > 0 ? total / (book.nodes.length * 5) : 0;
  // The morning arrives as the map fills: almost no glow while reading, more with every idea.
  const dawn = state.phase === "reading" ? 0.06 : state.phase === "finish" ? 0.45 + 0.55 * filled : 0.3 + 0.7 * filled;

  return (
    <div className="reader" data-phase={state.phase} data-view={state.view} data-busy={state.busy} style={{ "--dawn": dawn } as CSSProperties}>
      <div className="dawn" aria-hidden="true" />
      <ReaderHeader book={book} reader={reader} state={state} />
      {state.phase === "finish" && state.session ? (
        <Receipt book={book} reader={reader} state={state} session={state.session} />
      ) : (
        <main className="desk">
          {state.phase === "reading" ? (
            <ChapterText book={book} reader={reader} state={state} />
          ) : (
            <RecallPanel book={book} reader={reader} state={state} examples={examples} />
          )}
          <section className="map-side" aria-label="Concept map" data-pen-area data-scroller>
            <ConceptMap book={book} reader={reader} state={state} />
            {state.cardId && <IdeaDetail key={state.cardId} book={book} reader={reader} state={state} nodeId={state.cardId} />}
          </section>
          {state.phase === "reading" && <ReadingBar reader={reader} state={state} />}
        </main>
      )}
      <LiveInkCursor pen={reader.pen} />
    </div>
  );
}
