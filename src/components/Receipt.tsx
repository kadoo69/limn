"use client";

import { useState } from "react";
import { askTomorrow } from "@/lib/client/again";
import { EXPLAINED, isDisputed, langOfText, levelOf, pageLabel, wasAsked, weakest } from "@/lib/client/levels";
import { copyText, type Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { typeset } from "@/lib/client/typeset";
import { encodeState, toMarkdownNotes } from "@/lib/export/markdown";
import type { BookGraph, SessionState } from "@/lib/types";
import { BookLine } from "./BookLine";
import { Bird } from "./Bird";
import { Scene } from "./Scene";
import s from "./Receipt.module.css";

interface Props { book: BookGraph; reader: Reader; state: ReaderState; session: SessionState }

const MOST_AGAIN = 3;

/** Finish opens with the book standing open, a bird in its tree for each thing the reader can explain. */
export function FinishHead({ book, reader, state, session }: Props) {
  const t = state.words;
  const levels = book.nodes.filter((n) => levelOf(session, n.id) >= EXPLAINED && !isDisputed(session, n.id)).map((n) => levelOf(session, n.id));
  const some = levels.length;
  return (
    <header className="finish-head">
      <Scene levels={levels} book={book} />
      <h1>{some === 0 ? t.finishNone : t.finishSome(some)}</h1>
      <button type="button" className="press onward" onClick={reader.resume}>{t.keepGoing}</button>
    </header>
  );
}

/** What the reader can explain, the few lines worth another look, and a promise for tomorrow. */
export function FinishRest({ book, reader, state, session }: Props) {
  const t = state.words;
  const [kept, setKept] = useState(false);
  const [copied, setCopied] = useState<{ done: string; text: string; ok: boolean } | null>(null);
  const copy = async (done: string, text: string) => setCopied({ done, text, ok: await copyText(text) });

  const can = book.nodes
    .filter((n) => levelOf(session, n.id) >= EXPLAINED && !isDisputed(session, n.id))
    .sort((a, b) => levelOf(session, b.id) - levelOf(session, a.id) || a.depth - b.depth);
  // Only what the reader has met. A part they have not read is not a gap.
  const again = weakest(book, session, book.nodes.length).filter((n) => wasAsked(session, n.id) && (levelOf(session, n.id) < EXPLAINED || isDisputed(session, n.id))).slice(0, MOST_AGAIN);
  // With nothing left to put right, tomorrow is for saying the same things again.
  const tomorrow = again.length > 0 ? again : can.slice(0, MOST_AGAIN);
  return (
    <div className="finish-rest">
      {can.length > 0 && (
        <section className={s.can} aria-labelledby="can">
          <h2 id="can">{t.canExplain}</h2>
          <ul>
            {can.map((n) => {
              const words = session.beliefs[n.id]?.evidenceSpan;
              return (
                <li key={n.id}>
                  <Bird level={levelOf(session, n.id)} className={s.bird} />
                  <h3 lang={book.language}>{n.title}</h3>
                  {words && <p lang={langOfText(words, book.language)}>“{typeset(words)}”</p>}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {again.length > 0 && (
        <section className={s.again} aria-labelledby="again">
          <h2 id="again">{t.reread}</h2>
          <ul>
            {again.map((n) => {
              const said = isDisputed(session, n.id) ? session.beliefs[n.id]?.misconceptionSpan : undefined;
              return (
                <li key={n.id}>
                  <button type="button" className={s.slip} onClick={() => reader.openAt(n.id)}>
                    <h3 lang={book.language}>{n.title}</h3>
                    <BookLine book={book} node={n} />
                    {said && <p className={s.youSaid}>{t.youSaidLine(typeset(said))}</p>}
                    <span className="onward">{[t.onThePage, pageLabel(n, t)].filter(Boolean).join(", ")}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {tomorrow.length > 0 && (
        <div className="tomorrow">
          {kept ? <p role="status">{t.tomorrowSet}</p> : (
            <button type="button" className="press" onClick={() => setKept(askTomorrow(book.id, tomorrow.map((n) => n.id)))}>{t.tomorrow}</button>
          )}
        </div>
      )}
      <footer>
        <button type="button" className="link" onClick={() => void copy(t.notesCopied, toMarkdownNotes(book, session))}>{t.copyNotes}</button>
        <button type="button" className="link" onClick={() => void copy(t.stateCopied, encodeState(session))}>{t.copyState}</button>
        <div role="status">
          {copied?.ok && <p className="quiet">{copied.done}</p>}
          {copied && !copied.ok && (
            <label className="copy-by-hand">{t.copyBlocked}
              <textarea readOnly rows={4} value={copied.text} onFocus={(e) => e.target.select()} />
            </label>
          )}
        </div>
      </footer>
    </div>
  );
}
