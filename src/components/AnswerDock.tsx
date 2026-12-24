"use client";

import { styleEffect } from "motion";
import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import { exampleAnswers, type ExampleAnswer } from "@/lib/client/chapter";
import { nodeById, SPEECH_LANGS } from "@/lib/client/levels";
import { MAX_ANSWER, type Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph, SpeechLang } from "@/lib/types";
import { MoreIcon, SendIcon } from "./icons";
import { TalkButton } from "./TalkButton";

interface Props { book: BookGraph; reader: Reader; state: ReaderState; examples: ExampleAnswer[] }

/** Labels the app writes itself. The samples bring their own, already in the book's language. */
const HINDI_LABELS: Record<string, string> = {
  "A full answer to this question": "इस सवाल का पूरा जवाब",
  "A full answer": "पूरा जवाब",
  "Only naming it": "सिर्फ़ नाम लेना",
  "A common mix-up": "एक आम उलझन",
  "Trying to trick it": "चकमा देने की कोशिश",
};

export function AnswerDock({ book, reader, state, examples }: Props) {
  const menu = useRef<HTMLDetailsElement>(null);
  const line = useRef<HTMLElement>(null);
  const t = state.words;
  const listening = state.busy === "listening";
  const working = state.busy !== "idle" && !listening;
  const about = nodeById(book, state.session?.currentNodeId ?? null);
  const written = state.draft.trim() !== "";
  const note = state.notice ?? (state.live === false ? t.keyOff : null);

  useEffect(() => {
    const ending = new AbortController();
    const shut = (e: Event) => {
      const el = menu.current;
      if (el?.open && !(e.target instanceof Node && el.contains(e.target))) el.open = false;
    };
    window.addEventListener("pointerdown", shut, { signal: ending.signal });
    const stop = line.current ? styleEffect(line.current, { scaleX: reader.volume }) : undefined;
    return () => {
      ending.abort();
      stop?.();
    };
  }, [reader]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void reader.send(state.draft, "typed");
  };
  const typed = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (!working && written) void reader.send(state.draft, "typed");
  };
  const fromMenu = (act: () => void) => () => {
    if (menu.current) menu.current.open = false;
    act();
  };
  const escaped = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !menu.current?.open) return;
    menu.current.open = false;
    menu.current.querySelector("summary")?.focus();
  };
  /** The menu opens to the side with more room, and stops short of the question. */
  const fit = () => {
    const [el, panel] = [menu.current, menu.current?.querySelector<HTMLElement>(":scope > div")];
    if (!el?.open || !panel) return;
    const question = document.querySelector(".question h1")?.getBoundingClientRect().bottom ?? 0;
    const dock = el.closest("[data-dock]")?.getBoundingClientRect();
    const [above, below] = [(dock?.top ?? window.innerHeight) - question - 24, window.innerHeight - (dock?.bottom ?? window.innerHeight) - 30];
    el.dataset.down = String(below > above);
    panel.style.setProperty("--room", `${Math.max(180, above, below)}px`);
  };

  return (
    <form className="answer" data-listening={listening} onSubmit={submit}>
      <div className="answer-words">
          {listening ? (
            <p className="answer-heard" aria-live="off" data-empty={!state.heard}>{state.heard || t.listening}</p>
          ) : (
            <textarea
              rows={2} maxLength={MAX_ANSWER} value={state.draft} readOnly={working}
              aria-label={t.typeLabel} placeholder={note && !written ? "" : t.sayOrType}
              onChange={(e) => reader.dispatch({ type: "draft", text: e.target.value })} onKeyDown={typed}
            />
          )}
          {/* A message takes the place of the hint, on the same line. With words already written it goes under them. */}
          {!listening && <p className="answer-note" role="status" data-under={written}>{note}</p>}
        </div>
      <div className="dock" data-dock>
        <i className="dock-light" ref={line} aria-hidden="true" />
        <TalkButton
          reader={reader} words={t} ready={!working && Boolean(state.live)} listening={listening} next={state.tryAgain}
          onPress={() => (listening ? reader.stopListening() : void reader.listen("answer"))}
        />
        {state.handsFree === "on" && <button type="button" className="link" onClick={reader.stopHandsFree}>{t.stopHandsFree}</button>}
        {state.handsFree === "offered" && !listening && !written && <button type="button" className="link hands-free" onClick={reader.goHandsFree}>{t.handsFree}</button>}
        {written && !listening && <button type="submit" className="send" aria-label={t.send} disabled={working}><SendIcon /></button>}
        <span className="dock-gap" />
        <button type="button" className="link soft" data-act="just_tell_me" disabled={working || listening} onClick={() => void reader.command("just_tell_me")}>{t.justTell}</button>
        <details className="dock-menu" ref={menu} onKeyDown={escaped} onToggle={fit}>
          <summary data-act="more"><MoreIcon /><span>{t.more}</span></summary>
          <div>
            <p>{t.examples}</p>
            <ul>
              {exampleAnswers(book, about, examples).map((example) => (
                <li key={example.label}>
                  <button type="button" disabled={working || listening} onClick={fromMenu(() => void reader.send(example.text, "example"))}>
                    <strong>{(t.lang === "hi" && HINDI_LABELS[example.label]) || example.label}</strong><span lang={book.language}>{example.text}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="dock-choices">
              <button type="button" className="link" data-act="easier" disabled={working} onClick={fromMenu(() => void reader.command("easier"))}>{t.easier}</button>
              <button type="button" className="link" data-act="harder" disabled={working} onClick={fromMenu(() => void reader.command("harder"))}>{t.harder}</button>
              <label>{t.iSpeak}
                <select value={state.lang} onChange={(e) => reader.setLang(e.target.value as SpeechLang)}>
                  {SPEECH_LANGS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                </select>
              </label>
            </div>
          </div>
        </details>
      </div>
    </form>
  );
}
