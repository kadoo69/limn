"use client";

import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import { styleEffect, transformValue } from "motion";
import { SPEECH_LANGS } from "@/lib/client/levels";
import { typeset } from "@/lib/client/typeset";
import type { SpeechLang } from "@/lib/types";
import { still } from "./heroInk";
import s from "./Recall.module.css";
import { MAX_WORDS, type Tryout, type TryState } from "./tryout";

/** Beside the shut book: one question, somewhere to answer it, and the points it listens for. */
export function Recall({ tryout, state, shut }: { tryout: Tryout; state: TryState; shut: boolean }) {
  const { phase, mode, question, draft, listening, notice, lang, live, settled, tried } = state;
  const field = useRef<HTMLTextAreaElement>(null);
  const talk = useRef<HTMLSpanElement>(null);
  const example = mode === "example";
  const working = phase === "weighing";
  const written = draft.trim() !== "";

  useEffect(() => {
    if (!shut || example || !window.matchMedia("(pointer: fine)").matches) return;
    const timer = setTimeout(() => field.current?.focus({ preventScroll: true }), still() ? 0 : 1_200);
    return () => clearTimeout(timer);
  }, [shut, example]);
  useEffect(() => {
    if (!talk.current) return;
    return styleEffect(talk.current, { scale: transformValue(() => 1 + 0.45 * tryout.volume.get()) });
  }, [tryout]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void tryout.send();
  };
  const typed = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    void tryout.send();
  };
  const word = working && !settled ? "Reading your words against the page" : (notice ?? (example ? "An example, typed for you" : ""));

  return (
    <form className={s.recall} onSubmit={submit} inert={!shut} data-shut={shut} data-working={working && !settled}>
      <div className={s.answer}>
        <h2>{typeset(question)}</h2>
        <textarea
          ref={field} rows={3} maxLength={MAX_WORDS} value={draft} readOnly={listening || working || example}
          aria-label="What you remember" placeholder={listening ? "Listening" : live ? "Say it, or type it" : "Type what you remember"}
          onChange={(e) => tryout.type(e.target.value)} onKeyDown={typed}
        />
        <div className={s.tools}>
          <button type="button" className={s.talk} hidden={live === false} disabled={!live || working || example} aria-pressed={listening} onClick={() => (listening ? tryout.stopListening() : void tryout.listen())}>
            <span className={s.lamp}><span ref={talk} data-talk-light /></span>{listening ? "Done" : "Talk"}
          </button>
          {tried && live && !example && (
            <label className={s.lang}><span className="unseen">I will speak</span>
              <select value={lang} disabled={listening || working} onChange={(e) => tryout.setLang(e.target.value as SpeechLang)}>
                {SPEECH_LANGS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
            </label>
          )}
          {written && !listening && !example && !settled && <button type="submit" className="press" disabled={working}>Open the book</button>}
        </div>
        <p className={s.notice} role={notice ? "alert" : undefined}>{word}</p>
      </div>
      <Listening state={state} />
    </form>
  );
}

/** Blank until a point is said, so nothing is given away. The pen's light while Prism only thinks so, ink once it counts. */
function Listening({ state: { marks, heard, current, settled } }: { state: TryState }) {
  return (
    <div className={s.listening}>
      <p>Listening for</p>
      <ol>
        {marks.map(({ node, verdict }, i) => {
          const counted = verdict === "clear" || verdict === "partly" || verdict === "named";
          const how = counted ? "ink" : verdict === "differs" ? "pen" : heard.includes(node.id) ? "light" : "blank";
          return (
            <li key={node.id} data-how={how} data-current={!settled && node.id === current}>
              {how === "blank" ? <span className="unseen">Point {i + 1}, not said yet</span> : <span key={how}>{node.title}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
