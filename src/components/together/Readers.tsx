"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { ChevronIcon } from "../icons";
import { useShut } from "../useShut";
import type { Company, CompanyState } from "./company";
import s from "./together.module.css";
import { TogetherSheet } from "./TogetherSheet";
import { togetherWords } from "./words";

/** How far the page moves before the reader is reading on, in pixels. */
const READS_ON = 60;

/** Tells when the reader has moved the page this far with their own hand. What moves by itself, such as the way to a friend, does not count. */
function useReadOn(on: boolean, far: () => number, done: () => void) {
  const now = useRef({ far, done });
  useEffect(() => {
    now.current = { far, done };
  });
  useEffect(() => {
    if (!on) return;
    let from: number | null = null;
    // The browser may already have moved the page for the very push that is being told, so the last place it lay counts.
    let lies = window.scrollY;
    const ending = new AbortController();
    const how = { passive: true, signal: ending.signal };
    const moves = () => void (from ??= lies);
    for (const kind of ["wheel", "touchmove", "keydown", "pointerdown"]) window.addEventListener(kind, moves, how);
    window.addEventListener("scroll", () => {
      lies = window.scrollY;
      if (from !== null && Math.abs(lies - from) > now.current.far()) now.current.done();
    }, how);
    return () => ending.abort();
  }, [on]);
}

/** The control in the bar. Alone it says "Read together". With friends it says "Together" and stays as it is, whatever they do. Pressed, it tells where they are. */
export function Readers({ company, shared, reader, state, asked, onAsked }: { company: Company; shared: CompanyState; reader: Reader; state: ReaderState; /** Opened from somewhere else on the page. */ asked: boolean; onAsked: (open: boolean) => void }) {
  const t = togetherWords(state.words.lang);
  const root = useRef<HTMLDivElement>(null);
  useShut(root, asked, useCallback(() => onAsked(false), [onAsked]));
  const together = shared.phase === "live" || shared.phase === "away";
  useReadOn(asked && together && shared.mates.length > 0, () => READS_ON, () => onAsked(false));

  /** The reader has gone to look at a friend's line. part: where that line is. */
  const [visit, setVisit] = useState<{ part: string | null; byKey: boolean } | null>(null);
  const go = (at: string, byKey: boolean) => {
    onAsked(false);
    setVisit(reader.visit(at) ? { part: state.part === null ? null : (company.spots.get(at)?.part ?? null), byKey } : null);
  };
  const back = () => {
    setVisit(null);
    reader.goBack();
  };
  return (
    <>
      <div className={`bar-slip ${s.readers}`} ref={root}>
        <button type="button" className={s.with} data-tour="with" aria-expanded={asked} aria-label={together ? t.seeWhere : undefined} title={together ? t.seeWhere : undefined} onClick={() => onAsked(!asked)}>
          {together ? <>{t.together}<ChevronIcon /></> : t.readTogether}
        </button>
        {asked && (
          <>
            <div className={s.backdrop} aria-hidden="true" onClick={() => onAsked(false)} />
            <div className={`slip-down ${s.slipDown}`}><TogetherSheet company={company} shared={shared} words={t} stickies={state.stickies} onDone={() => onAsked(false)} onGo={go} /></div>
          </>
        )}
      </div>
      {visit && !asked && state.phase === "reading" && state.part === visit.part && <Back label={t.backToLine} byKey={visit.byKey} onBack={back} onStay={() => setVisit(null)} />}
    </>
  );
}

/** The way back to the reader's own line, hanging from the bar. It goes once they have read on from where they are. */
function Back({ label, byKey, onBack, onStay }: { label: string; byKey: boolean; onBack: () => void; onStay: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useReadOn(true, () => window.innerHeight, onStay);
  useEffect(() => {
    if (byKey) button.current?.focus({ preventScroll: true });
  }, [byKey]);
  return <div className={s.tab} data-way-back><button type="button" ref={button} onClick={onBack}>{label}</button></div>;
}
