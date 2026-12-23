"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Reader, type Recording as RecordedRun } from "@/lib/client/reader";
import type { BookGraph } from "@/lib/types";
import { ConceptMap } from "./ConceptMap";
import { LastTurn } from "./LastTurn";
import { LiveInkCursor } from "./LiveInkCursor";
import { Question } from "./Question";
import { Slip } from "./RecallPanel";
import s from "./Recording.module.css";

/** Plays a real recorded session in place of the book on Home, and says when it was recorded. */
export function Recording({ book, recording, onLeave }: { book: BookGraph; recording: RecordedRun; onLeave: () => void }) {
  const [reader] = useState(() => new Reader(book, true));
  const state = useSyncExternalStore(reader.subscribe, reader.getState, reader.getState);
  const [playing, setPlaying] = useState(true);
  const [round, setRound] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void reader.playRecording(recording, controller.signal).then(() => {
      if (!controller.signal.aborted) setPlaying(false);
    });
    return () => controller.abort();
  }, [reader, recording, round]);
  const again = () => {
    setPlaying(true);
    setRound((n) => n + 1);
  };

  return (
    <section className={s.recording} aria-labelledby="recording-title">
      <header>
        <h1 id="recording-title">A recorded session</h1>
        <p>Recorded on {recording.recordedAt.slice(0, 10)} with {book.title}. {recording.steps.filter(({ turn }) => turn.command === null).length} answers marked by Sarvam Prism, shown at reading pace.</p>
        <div>
          <button type="button" className="press" onClick={onLeave}>Try it yourself</button>
          {!playing && <button type="button" className="link" onClick={again}>Play it again</button>}
        </div>
      </header>
      {state.session && (
        <div className={s.stage} data-phase="recall">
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
