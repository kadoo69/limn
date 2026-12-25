"use client";

import { useCallback, useRef, useSyncExternalStore } from "react";
import { aheadOf } from "@/lib/client/ahead";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { useShut } from "../useShut";
import type { Company, CompanyState } from "./company";
import s from "./together.module.css";
import { TogetherSheet } from "./TogetherSheet";
import { Who } from "./Who";
import { togetherWords } from "./words";

/** The control in the bar. Alone it says "Read together". With friends it says who is here, and under it what they have left ahead. */
export function Readers({ company, shared, reader, state, asked, onAsked }: { company: Company; shared: CompanyState; reader: Reader; state: ReaderState; /** Opened from somewhere else on the page. */ asked: boolean; onAsked: (open: boolean) => void }) {
  const t = togetherWords(state.words.lang);
  const root = useRef<HTMLDivElement>(null);
  useShut(root, asked, useCallback(() => onAsked(false), [onAsked]));
  const together = shared.phase === "live" || shared.phase === "away";
  return (
    <>
      <div className={`bar-slip ${s.readers}`} ref={root}>
        <button type="button" className={s.with} data-together={together} aria-expanded={asked} aria-label={together ? [t.readTogether, t.you, ...shared.mates.map((m) => m.name)].join(", ") : undefined} onClick={() => onAsked(!asked)}>
          {together ? <><Who tint={shared.me?.tint ?? 0}>{t.you}</Who>{shared.mates.map((m) => <span key={m.key} data-here={m.place !== null}><Who tint={m.tint}>{m.name}</Who></span>)}</> : t.readTogether}
        </button>
        {asked && (
          <>
            <div className={s.backdrop} aria-hidden="true" onClick={() => onAsked(false)} />
            <div className={`slip-down ${s.slipDown}`}><TogetherSheet company={company} shared={shared} words={t} stickies={state.stickies} onDone={() => onAsked(false)} /></div>
          </>
        )}
      </div>
      {together && shared.mates.length > 0 && !asked && state.phase === "reading" && <Tab company={company} shared={shared} reader={reader} state={state} />}
    </>
  );
}

/** A tab of paper hanging from the bar: the way to each friend, and what waits. */
function Tab({ company, shared, reader, state }: { company: Company; shared: CompanyState; reader: Reader; state: ReaderState }) {
  const t = togetherWords(state.words.lang);
  const here = useSyncExternalStore(company.subscribeHere, company.getHere, () => null);
  const folded = shared.mates.flatMap((m) => m.notes.filter((n) => !shared.opened.includes(n.id)).map((n) => ({ id: n.id, at: n.at, name: m.name })));
  const ahead = aheadOf(company.spots, folded, here);
  const present = shared.mates.filter((m) => m.place?.at);
  const left = shared.mates.some((m) => m.notes.length > 0);
  if (present.length === 0 && !left) return null;
  // Something new on a page that has already been read would never be met again by reading on.
  const nth = (at: string | null) => (at === null ? undefined : company.spots.get(at)?.nth) ?? 0;
  const passed = folded.find((n) => shared.landed.includes(n.id) && nth(n.at) < nth(here));
  return (
    <div className={s.tab}>
      {present.map(({ key, name, tint, place }) => (
        <button key={key} type="button" onClick={() => place?.at && reader.goTo(place.at)}>
          <Who tint={tint}>{place?.writing ? t.writing(name) : t.goTo(name)}</Who>
        </button>
      ))}
      {passed && <button type="button" onClick={() => reader.goTo(passed.at)}>{t.passed(passed.name, state.words.page(company.spots.get(passed.at)?.page ?? 1))}</button>}
      {left && !passed && <p role="status">{ahead ? t.ahead(ahead.count, ahead.name, state.words.page(ahead.page)) : folded.length === 0 && t.noneAhead}</p>}
    </div>
  );
}
