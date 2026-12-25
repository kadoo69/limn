"use client";

import { useEffect, type CSSProperties } from "react";
import { langOfText, nodeById } from "@/lib/client/levels";
import { plain } from "@/lib/client/pageLayout";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph } from "@/lib/types";
import { CutEdge } from "./CutEdge";
import { CloseIcon, PauseIcon, PlayIcon, StepIcon } from "./icons";
import { Speed } from "./ReadingBar";

/** What the reader hears on the way down, one key line at a time, with where they are and how to steer. */
export function Dive({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  const t = state.words;
  const { dive } = state;
  const on = dive !== null;
  useEffect(() => {
    if (!on) return;
    const pressed = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") return reader.stopDive();
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (step) {
        e.preventDefault();
        return reader.steerDive(step);
      }
      if (e.key !== " " || (e.target instanceof Element && e.target.closest("button, a, input, textarea"))) return;
      e.preventDefault();
      const now = reader.getState().dive;
      if (now?.held) reader.steerDive(0);
      else reader.holdDive();
    };
    const how = { passive: true };
    window.addEventListener("keydown", pressed);
    window.addEventListener("wheel", reader.holdDive, how);
    window.addEventListener("touchmove", reader.holdDive, how);
    return () => {
      window.removeEventListener("keydown", pressed);
      window.removeEventListener("wheel", reader.holdDive);
      window.removeEventListener("touchmove", reader.holdDive);
    };
  }, [on, reader]);

  const node = dive && nodeById(book, dive.stops[dive.at]);
  if (!dive || !node) return null;
  const lang = langOfText(node.keyMechanism, book.language);
  // In a chapter the reader added, the short version can be the line itself, and then it is not called plain words.
  const own = plain(node.verbatimPassage).includes(plain(node.keyMechanism));
  const next = reader.partAfter();
  return (
    <section className="dive" data-over={dive.over} data-held={dive.held} aria-label={t.dive} data-keep-pen>
      <CutEdge />
      {dive.over ? (
        <div className="dive-words" key="over">
          <p className="dive-say" role="status"><span>{t.diveOver}</span></p>
          <p className="quiet">{t.diveOverNote}</p>
          <div className="dive-after">
            <button type="button" className="press" onClick={() => (reader.stopDive(true), reader.fromTheTop())}>{t.diveRead}</button>
            {next && <button type="button" className="link" onClick={() => reader.diveInto(next.topic.id)}>{t.diveNext}</button>}
            <button type="button" className="link" onClick={() => reader.steerDive(0)}>{t.diveAgain}</button>
          </div>
        </div>
      ) : (
        <div className="dive-words" key={node.id}>
          <p className="dive-say" lang={lang} role="status">
            {node.keyMechanism.split(/(?<= )/).map((word, i) => <span key={i} style={{ "--i": i } as CSSProperties}>{word}</span>)}
          </p>
          <p className="quiet dive-plain">{(own ? t.diveOwn : t.divePlain)(t.page(node.pageNumber ?? 1))}</p>
        </div>
      )}
      <ol className="dive-stops" aria-label={t.diveStops}>
        {dive.stops.map((id, i) => (
          <li key={id} data-state={dive.over || i < dive.at ? "past" : i === dive.at ? "here" : "ahead"}>
            <button type="button" lang={book.language} aria-current={!dive.over && i === dive.at ? "step" : undefined} onClick={() => void reader.dive(i)}><span>{nodeById(book, id)?.title}</span></button>
          </li>
        ))}
      </ol>
      <div className="dive-ways">
        {!dive.over && (
          <>
            <button type="button" className="listen-hold" aria-label={dive.held ? t.carryOnReading : t.pauseReading} onClick={() => (dive.held ? reader.steerDive(0) : reader.holdDive())}>{dive.held ? <PlayIcon /> : <PauseIcon />}</button>
            <button type="button" className="round" aria-label={t.diveBack} title={t.diveBack} disabled={dive.at === 0} onClick={() => reader.steerDive(-1)}><StepIcon back /></button>
            <button type="button" className="round" aria-label={t.diveOn} title={t.diveOn} disabled={dive.at === dive.stops.length - 1} onClick={() => reader.steerDive(1)}><StepIcon /></button>
            <Speed reader={reader} state={state} />
          </>
        )}
        <button type="button" className="round" aria-label={t.diveStop} title={t.diveStop} onClick={() => reader.stopDive()}><CloseIcon /></button>
      </div>
    </section>
  );
}
