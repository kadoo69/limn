"use client";

import { useState, type FormEvent } from "react";
import { langOfText } from "@/lib/client/levels";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { KnowMark } from "@/lib/types";
import { By } from "./By";
import { TalkButton } from "./TalkButton";

/** The reader says what they already know. Below it the pages of the chapter answer. */
export function KnowThis({ reader, state, example }: { reader: Reader; state: ReaderState; example: string | null }) {
  const t = state.words;
  const { known, busy } = state;
  const [text, setText] = useState("");
  const [again, setAgain] = useState(false);
  const listening = busy === "listening";
  const send = (e?: FormEvent) => {
    e?.preventDefault();
    if (!text.trim()) return;
    setAgain(false);
    void reader.know(text);
  };
  if (known && !again) {
    const count = (mark: KnowMark) => known.marks.filter((m) => m.mark === mark).length;
    const [quiet, fresh, against] = [count("known"), count("new"), count("against")];
    return (
      <div className="know" data-done aria-live="polite">
        <p className="know-counts">
          {quiet + against === 0 ? t.allNew : (
            <>
              {quiet > 0 && <span data-mark="known">{t.knownCount(quiet)}</span>}
              {fresh > 0 && <span data-mark="new">{t.newCount(fresh)}</span>}
              {against > 0 && <span data-mark="against">{t.againstCount(against)}</span>}
            </>
          )}
        </p>
        <p className="know-by"><By model="prism" did="Weighed" lang={t.lang} /></p>
        <div className="know-ways">
          {fresh + against > 0 && <button type="button" className="press" onClick={reader.readNew}>{t.startNew}</button>}
          <button type="button" className="link" onClick={() => (setText(known.text), setAgain(true))}>{t.sayMore}</button>
          <button type="button" className="link" onClick={() => (setText(""), reader.forgetKnown())}>{t.clearMarks}</button>
        </div>
      </div>
    );
  }
  if (state.live === false) return null;
  const waiting = busy === "hearing" ? t.waiting.hearing : busy === "weighing" ? t.marking : null;
  return (
    <form className="know" onSubmit={send}>
      <h2>{t.aboutThis}</h2>
      <p className="know-how">{t.aboutThisHow}</p>
      <div className="know-field" data-tour="know">
        <TalkButton
          reader={reader} words={t} listening={listening} next={false} ready={state.live === true && (busy === "idle" || listening)}
          onPress={() => (listening ? reader.stopListening() : void reader.listen("know").then(() => setAgain(false)))}
        />
        {listening || waiting ? (
          <p role="status" data-heard={Boolean(state.heard)}>{state.heard || waiting || t.listening}</p>
        ) : (
          <textarea
            rows={2} value={text} maxLength={2000} aria-label={t.aboutThisField} placeholder={t.aboutThisHint}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && (e.preventDefault(), send())}
          />
        )}
        {text.trim() !== "" && busy === "idle" && <button type="submit" className="press">{t.markIt}</button>}
      </div>
      {(listening || waiting) && state.heard && <p className="know-by"><By model="saaras" did="Heard" lang={t.lang} /></p>}
      {example && text === "" && busy === "idle" && (
        <p className="know-try">{t.orTry}: <button type="button" lang={langOfText(example, reader.book.language)} onClick={() => (setText(example), setAgain(false), void reader.know(example))}>“{example}”</button></p>
      )}
      {state.notice && <p className="know-notice" role="alert">{state.notice}</p>}
    </form>
  );
}
