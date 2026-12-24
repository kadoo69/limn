"use client";

import { useEffect, useState } from "react";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { CloseIcon, PauseIcon, PlayIcon } from "./icons";

/** While the book is read aloud: pause, carry on, stop. On a phone it also offers to start, once the page has moved. */
export function ReadingBar({ reader, state }: { reader: Reader; state: ReaderState }) {
  const t = state.words;
  const { aloud, notice, note } = state;
  const [moved, setMoved] = useState(false);
  // Told twice in a part: once when its first lines have gone by, and once when its end comes in.
  useEffect(() => {
    const [start, foot] = [document.querySelector(".bar-from"), document.querySelector(".page-end")];
    const past = new Map<Element | null, boolean>();
    const look = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting, boundingClientRect } of entries) past.set(target, boundingClientRect.top < 0 || (target === foot && isIntersecting));
      setMoved(past.get(start) === true && past.get(foot) !== true);
    });
    for (const el of [start, foot]) if (el) look.observe(el);
    return () => look.disconnect();
  }, []);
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

  const trouble = !aloud && !note ? notice : null;
  if (state.dive || state.skip) return null;
  if (!aloud && !trouble) {
    return (
      <div className="listen-bar" data-idle data-shown={moved && !note} inert={!moved || Boolean(note)}>
        {state.live && <button type="button" className="listen" onClick={() => void reader.readAloud()}><span><PlayIcon /></span>{t.readToMe}</button>}
        <button type="button" className="link" onClick={() => void reader.skipAhead()}>{t.bored}</button>
      </div>
    );
  }
  const paused = aloud === "paused";
  return (
    <div className="listen-bar" data-shown="true" data-state={aloud ?? "trouble"}>
      {aloud && <button type="button" className="listen-hold" onClick={reader.holdAloud} aria-label={paused ? t.carryOnReading : t.pauseReading}>{paused ? <PlayIcon /> : <PauseIcon />}</button>}
      <p role="status">{trouble ?? (paused ? t.paused : aloud === "waiting" ? t.voiceComing : t.readingToYou)}</p>
      {aloud && <button type="button" className="link" onClick={() => void reader.skipAhead()}>{t.bored}</button>}
      {trouble && <button type="button" className="link" onClick={() => void reader.readAloud()}>{t.readToMe}</button>}
      <button type="button" className="round" aria-label={aloud ? t.stopReading : t.close} onClick={() => (aloud ? reader.stopAloud() : reader.dispatch({ type: "notice", text: null }))}><CloseIcon /></button>
    </div>
  );
}
