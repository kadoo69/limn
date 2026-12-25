"use client";

import { useEffect } from "react";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { By } from "./By";
import { CloseIcon, PauseIcon, PlayIcon } from "./icons";
import { useTold } from "./story/useTold";

interface Props { reader: Reader; state: ReaderState }

/** How fast the voice is heard. Each press goes one step on, and what is being said goes on at that speed. */
export function Speed({ reader, state }: Props) {
  const name = `${state.words.speed}: ${state.speed}×`;
  return <button type="button" className="listen-speed" aria-label={name} title={state.words.speed} onClick={reader.nextSpeed}>{state.speed}×</button>;
}

/** Pause, carry on and stop, while the book is read aloud. */
function Hold({ reader, state }: Props) {
  const t = state.words;
  const paused = state.aloud === "paused";
  return (
    <>
      <button type="button" className="listen-hold" onClick={reader.holdAloud} aria-label={paused ? t.carryOnReading : t.pauseReading}>{paused ? <PlayIcon /> : <PauseIcon />}</button>
      <div className="listen-says">
        <p role="status">{paused ? t.paused : state.aloud === "waiting" ? t.voiceComing : t.readingToYou}</p>
        <By model="bulbul" did="Read" lang={t.lang} on={state.aloud === "reading"} />
      </div>
      <Speed reader={reader} state={state} />
      <button type="button" className="round" aria-label={t.stopReading} title={t.stopReading} onClick={() => reader.stopAloud()}><CloseIcon /></button>
    </>
  );
}

/** With two pages the controls of the voice stand on the left one, so they never lie on the words. */
export function ListenHere({ reader, state }: Props) {
  return (
    <div className="listen-here">
      <div><Hold reader={reader} state={state} /></div>
      <button type="button" className="link" onClick={() => void reader.skipAhead()}>{state.words.bored}</button>
    </div>
  );
}

/** On one page: a strip at the foot of the window, with the voice's controls while the book is read aloud, and otherwise what a tap can ask for. Anything that went wrong is said here too. */
export function ReadingBar({ reader, state, called }: Props & { called: boolean }) {
  const t = state.words;
  const { aloud, notice, note } = state;
  const { story, some: told } = useTold(reader, t);
  useEffect(() => {
    if (!aloud) return;
    const pressed = (e: KeyboardEvent) => {
      if (e.key === "Escape") return reader.stopAloud();
      const at = e.target instanceof Element ? e.target : null;
      if (e.key !== " " || at?.closest("button, input, textarea, select, summary, a")) return;
      e.preventDefault();
      reader.holdAloud();
    };
    const how = { passive: true };
    window.addEventListener("keydown", pressed);
    window.addEventListener("wheel", reader.lookedAround, how);
    window.addEventListener("touchmove", reader.lookedAround, how);
    return () => {
      window.removeEventListener("keydown", pressed);
      window.removeEventListener("wheel", reader.lookedAround);
      window.removeEventListener("touchmove", reader.lookedAround);
    };
  }, [aloud, reader]);

  if (state.dive || state.skip) return null;
  if (aloud) return <div className="listen-bar" data-state={aloud}><Hold reader={reader} state={state} /></div>;
  if (state.soFar) return null;
  if (state.visiting && !notice) return <div className="listen-bar" data-state="called"><button type="button" className="link" onClick={reader.comeBack}>{t.boredBack}</button></div>;
  if (called && !notice && (!story || told || state.live)) {
    return (
      <div className="listen-bar" data-state="called" data-keep-pen>
        {state.live && <button type="button" className="link facing-read" onClick={() => void reader.readAloud()}><PlayIcon />{t.readToMe}</button>}
        {!story && <button type="button" className="link" onClick={() => void reader.skipAhead()}>{t.bored}</button>}
        {told && <button type="button" className="link" onClick={() => reader.dispatch({ type: "so-far", open: true })}>{t.soFar}</button>}
      </div>
    );
  }
  if (!notice || note) return null;
  return (
    <div className="listen-bar" data-state="trouble">
      <p role="status">{notice}</p>
      <button type="button" className="link" onClick={() => void reader.readAloud()}>{t.readToMe}</button>
      <button type="button" className="round" aria-label={t.close} onClick={() => reader.dispatch({ type: "notice", text: null })}><CloseIcon /></button>
    </div>
  );
}
