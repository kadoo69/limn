"use client";

import { useRef } from "react";
import { hand } from "../home/hand";
import { CloseIcon } from "../icons";
import notes from "../notes/Notes.module.css";
import { useSettle } from "../notes/useSettle";
import s from "./together.module.css";
import type { TogetherWords } from "./words";

const KEY = "limn:offer-away";
/** Whether the reader has already said yes or no to this. It is asked once. */
export const offerIsAway = () => {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return true;
  }
};
export const putOfferAway = () => {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // A private window may refuse. Then it is only gone for this visit.
  }
};

/** One quiet slip in the margin, for somebody who reads alone. */
export function Offer({ at, words: t, onExample, onInvite, onAway, away }: { at: string; words: TogetherWords; onExample: () => void; onInvite: () => void; onAway: () => void; away: boolean }) {
  const sheet = useRef<HTMLDivElement>(null);
  const cast = useRef<HTMLElement>(null);
  useSettle(sheet, cast, false);
  return (
    <aside className={`${notes.slip} ${hand}`} data-slip data-kind="offer" data-at={at} data-keep-pen data-away={away} inert={away} aria-label={t.offer} lang={t.lang}>
      <div className={notes.hang}>
        <i className={notes.cast} ref={cast} />
        <div className={notes.sheet} ref={sheet}>
          <i className={notes.shadow} />
          <div className={notes.front}>
            <strong className={s.offer}>{t.offer}</strong>
            <div className={s.offerWays}>
              <button type="button" onClick={onExample}>{t.tryIt}</button>
              <button type="button" onClick={onInvite}>{t.invite}</button>
            </div>
            <button type="button" className={s.putAway} aria-label={t.putAway} title={t.putAway} onClick={onAway}><CloseIcon /></button>
          </div>
        </div>
      </div>
    </aside>
  );
}
