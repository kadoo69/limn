"use client";

import Link from "next/link";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { switchStore, turnLamp } from "@/lib/client/lamp";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { isStory } from "@/lib/client/story";
import type { BookGraph } from "@/lib/types";
import { showAround } from "./tour/asked";
import { useShut } from "./useShut";

/** How the page looks and sounds, behind one word in the bar. */
export function PageSettings({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  const t = state.words;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useShut(root, open, useCallback(() => setOpen(false), []));
  const lit = useSyncExternalStore(switchStore.subscribe, switchStore.get, switchStore.getOnServer);
  return (
    <div className="bar-slip" ref={root}>
      <button type="button" className="link" data-tour="look" aria-expanded={open} onClick={() => setOpen(!open)}>{t.settings}</button>
      {open && (
        <div className="slip-down page-settings">
          <Row name={t.lamplight}>
            {[false, true].map((on) => <button key={String(on)} type="button" aria-pressed={lit === on} data-lit-lamp={on} onClick={(e) => lit !== on && turnLamp(e.currentTarget)}>{on ? t.on : t.off}</button>)}
          </Row>
          {state.phase === "reading" && (
            <Row name={t.textSize}>
              {t.textSizes.map((name, size) => <button key={name} type="button" className="text-size" aria-pressed={state.textSize === size} aria-label={name} title={name} data-size={size} onClick={() => reader.setTextSize(size)}>A</button>)}
            </Row>
          )}
          {(state.phase === "reading" || state.phase === "recall") && (
            <Row name={t.voice}>
              {[true, false].map((muted) => <button key={String(muted)} type="button" aria-pressed={state.muted === muted} onClick={() => state.muted !== muted && reader.toggleSound()}>{muted ? t.off : t.on}</button>)}
            </Row>
          )}
          <Link className="link settings-palace" href={`/palace/${encodeURIComponent(book.id)}`}>{t.palace}</Link>
          {state.phase === "contents" && <button type="button" className="link settings-palace" onClick={() => { setOpen(false); showAround(isStory(book) ? "story" : "book", t.lang, root.current?.querySelector("button")); }}>{t.around}</button>}
        </div>
      )}
    </div>
  );
}

function Row({ name, children }: { name: string; children: React.ReactNode }) {
  return <div className="settings-row" role="group" aria-label={name}><span>{name}</span><div>{children}</div></div>;
}
