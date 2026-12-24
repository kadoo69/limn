"use client";

import { useEffect, useRef, useState } from "react";
import type { PlacedGuess } from "@/lib/client/guesses";
import { langOfText } from "@/lib/client/levels";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { typeset } from "@/lib/client/typeset";
import s from "./Notes.module.css";
import { Peel } from "./Peel";
import { useSettle } from "./useSettle";

interface Props { guess: PlacedGuess; who: string | null; reader: Reader; state: ReaderState; away: boolean }

/** The book's own note. One tempting sentence and two answers. It turns over to show who was right, and nobody keeps count. */
export function GuessNote({ guess, who, reader, state, away }: Props) {
  const t = state.words;
  const kept = state.guesses.find((g) => g.nodeId === guess.nodeId);
  const answered = kept !== undefined;
  const sheet = useRef<HTMLDivElement>(null);
  const cast = useRef<HTMLElement>(null);
  const line = useRef<HTMLButtonElement>(null);
  /** How tall the note is while it is in the air. Null while it lies on the page. */
  const [turning, setTurning] = useState<number | null>(null);
  useSettle(sheet, cast, answered);
  // The answer that was pressed has turned away, so the keyboard goes on from the back.
  const turned = answered && turning === null;
  const asked = useRef(!answered);
  useEffect(() => {
    if (!turned || !asked.current) return;
    asked.current = false;
    // In this same moment the browser may still count the pressed answer as focused.
    if (document.activeElement === document.body || sheet.current?.contains(document.activeElement)) line.current?.focus({ preventScroll: true });
  }, [turned]);

  const answer = (said: boolean) => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (sheet.current) {
      const { offsetHeight } = sheet.current;
      // The back may hold fewer words, but it is the same piece of paper.
      sheet.current.style.minHeight = `${offsetHeight}px`;
      if (!still) setTurning(offsetHeight);
    }
    void reader.guess(guess.nodeId, said);
  };
  const verdict = kept?.said === guess.holds ? t.guessRight : t.guessWrong(who);
  const because = guess.because ?? t.guessOtherwise;
  const lang = langOfText(guess.says, reader.book.language);

  const front = (
    <div className={s.front}>
      <span className={s.small}>{t.guessFirst}</span>
      <strong className={s.says} lang={lang}>{typeset(guess.says)}</strong>
      <div className={s.halves}>
        <button type="button" onClick={() => answer(true)}>{t.guessYes}</button>
        <button type="button" onClick={() => answer(false)}>{t.guessNo}</button>
      </div>
    </div>
  );
  const back = (own: boolean) => (
    <div className={s.back}>
      <strong className={s.verdict} aria-hidden="true">{verdict}</strong>
      <span className={s.because} lang={lang} aria-hidden="true">{typeset(because)}</span>
      <div className={s.halves}>
        <button type="button" ref={own ? line : undefined} onClick={() => reader.showLineOf(guess.nodeId)}>{t.showOn(t.page(guess.page))}</button>
      </div>
    </div>
  );
  return (
    <aside className={s.slip} data-slip data-kind="guess" data-at={guess.at} data-ahead="" data-keep-pen data-away={away} inert={away} aria-label={t.guessFirst} lang={t.lang}>
      <div className={s.hang}>
        <i className={s.cast} ref={cast} />
        <div className={s.sheet} ref={sheet} data-turning={turning !== null} data-turned={answered}>
          <i className={s.shadow} />
          {front}
          {back(true)}
        </div>
        {turning !== null && <Peel height={turning} front={front} back={back(false)} onDown={() => setTurning(null)} />}
      </div>
      <span className="unseen" role="status">{answered && `${verdict} ${because}`}</span>
    </aside>
  );
}
