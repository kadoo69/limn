"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Reader, type Recording as RecordedRun } from "@/lib/client/reader";
import type { BookGraph } from "@/lib/types";
import { ConceptMap } from "./ConceptMap";
import { LastTurn } from "./LastTurn";
import { LiveInkCursor } from "./LiveInkCursor";
import { Question } from "./Question";
import { Slip } from "./RecallPanel";

/** Plays a real recorded session. Home leaves this out entirely when there is no recording. */
export function Recording({ book, recording }: { book: BookGraph; recording: RecordedRun }) {
  const [reader] = useState(() => new Reader(book, true));
  const state = useSyncExternalStore(reader.subscribe, reader.getState, reader.getState);
  const [playing, setPlaying] = useState(false);
  const run = useRef<AbortController | null>(null);
  useEffect(() => () => run.current?.abort(), []);

  const press = async () => {
    if (playing) return run.current?.abort();
    const controller = new AbortController();
    run.current = controller;
    setPlaying(true);
    await reader.playRecording(recording, controller.signal);
    setPlaying(false);
  };

  return (
    <section className="recording" aria-labelledby="recording-title">
      <h2 id="recording-title">Watch one real session</h2>
      <p className="quiet">
        Recorded on {recording.recordedAt.slice(0, 10)} with {book.title}. {recording.steps.length} answers, shown at reading pace.
      </p>
      <button type="button" className="press" onClick={() => void press()}>{playing ? "Stop" : "Play"}</button>
      {state.session && (
        <div className="recording-stage" data-phase="recall">
          <div>
            <Question state={state} />
            <Slip book={book} reader={reader} nodeId={state.passageId} />
            {state.last && <LastTurn book={book} reader={reader} state={state} turn={state.last} />}
          </div>
          <div data-pen-area><ConceptMap book={book} reader={reader} state={state} /></div>
        </div>
      )}
      <LiveInkCursor pen={reader.pen} />
    </section>
  );
}
