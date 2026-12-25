"use client";

import { useEffect, useRef } from "react";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { isStory } from "@/lib/client/story";
import type { BookGraph } from "@/lib/types";
import { CutEdge } from "./CutEdge";
import { CloseIcon } from "./icons";
import { showAround } from "./tour/asked";
import { useTold } from "./story/useTold";

/** Everything else a reader can do from the left page, on a slip that comes up when it is asked for. */
export function MoreWays({ book, reader, state, close }: { book: BookGraph; reader: Reader; state: ReaderState; close: () => void }) {
  const t = state.words;
  const { named } = useTold(reader, t);
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    root.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    const pressed = (e: KeyboardEvent) => e.key === "Escape" && close();
    const outside = (e: PointerEvent) => e.target instanceof Node && !root.current?.contains(e.target) && close();
    window.addEventListener("keydown", pressed);
    window.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("keydown", pressed);
      window.removeEventListener("pointerdown", outside);
    };
  }, [close]);
  const then = (act: () => unknown) => () => {
    close();
    void act();
  };
  return (
    <section className="more-ways" ref={root} aria-label={t.more}>
      <CutEdge />
      <div className="more-do">
        <button type="button" className="link" onClick={then(() => reader.skipAhead())}>{t.bored}</button>
        {reader.stopsHere().length > 0 && <button type="button" className="link" onClick={then(() => reader.dive())}>{t.dive}</button>}
      </div>
      {state.part && reader.parts.length > 1 && (
        <>
          <h2 className="quiet">{t.parts}</h2>
          <ol className="more-parts">
            {reader.parts.map((part) => {
              const { topic } = part;
              return <li key={topic.id}><button type="button" lang={book.language} aria-current={topic.id === state.part ? "page" : undefined} onClick={then(() => topic.id !== state.part && reader.read(topic.id))}>{named(part)}</button></li>;
            })}
          </ol>
        </>
      )}
      {state.live && <p className="quiet more-hint">{t.tapHint}</p>}
      <button type="button" className="link more-around" onClick={then(() => showAround(isStory(book) ? "storyPage" : "page", t.lang))}>{t.around}</button>
      <button type="button" className="round more-close" aria-label={t.close} title={t.close} onClick={close}><CloseIcon /></button>
    </section>
  );
}