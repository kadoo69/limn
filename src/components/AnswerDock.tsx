"use client";

import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import { exampleAnswers, type ExampleAnswer } from "@/lib/client/chapter";
import { nodeById, SPEECH_LANGS } from "@/lib/client/levels";
import { MAX_ANSWER, type Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph, SpeechLang } from "@/lib/types";
import { MoreIcon, SendIcon } from "./icons";
import { TalkOrb } from "./TalkOrb";

interface Props { book: BookGraph; reader: Reader; state: ReaderState; examples: ExampleAnswer[] }

export function AnswerDock({ book, reader, state, examples }: Props) {
  const menu = useRef<HTMLDetailsElement>(null);
  const listening = state.busy === "listening";
  const working = state.busy !== "idle" && !listening;
  const about = nodeById(book, state.session?.currentNodeId ?? null);
  const written = state.draft.trim() !== "";

  useEffect(() => {
    const ending = new AbortController();
    const shut = (e: Event) => {
      const el = menu.current;
      if (el?.open && !(e.target instanceof Node && el.contains(e.target))) el.open = false;
    };
    window.addEventListener("pointerdown", shut, { signal: ending.signal });
    return () => ending.abort();
  }, []);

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

  return (
    <div className="dock" data-dock data-listening={listening}>
      {state.live === false && <p className="dock-note">Live scoring is off because this copy has no Sarvam key. Typing, the map and the prepared questions work.</p>}
      {state.notice && <p className="dock-note" role="alert">{state.notice}</p>}
      <form className="dock-answer" onSubmit={submit}>
        <TalkOrb
          reader={reader} lit={!working && Boolean(state.live)} listening={listening}
          onPress={() => (listening ? reader.stopListening() : void reader.listen("answer"))}
        />
        <div className="dock-words">
          {listening ? (
            <p className="dock-heard" aria-live="off">{state.heard || "Listening. Pause for three seconds when you are done."}</p>
          ) : (
            <textarea
              rows={1} maxLength={MAX_ANSWER} value={state.draft} readOnly={working}
              aria-label="Type what you remember" placeholder={state.live === false ? "Type what you remember" : "Say it, or type it here"}
              onChange={(e) => reader.dispatch({ type: "draft", text: e.target.value })} onKeyDown={typed}
            />
          )}
          <div className="dock-tools">
            <button type="button" className="link" disabled={working || listening || !about} onClick={() => void reader.command("just_tell_me")}>Just tell me</button>
            <details className="dock-menu" ref={menu} onKeyDown={escaped}>
              <summary><MoreIcon /><span>More</span></summary>
              <div>
                <p>Example answers</p>
                <ul>
                  {exampleAnswers(book, about, examples).map((example) => (
                    <li key={example.label}>
                      <button type="button" disabled={working || listening} onClick={fromMenu(() => void reader.send(example.text, "example"))}>
                        <strong>{example.label}</strong><span lang={book.language}>{example.text}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="dock-choices">
                  <button type="button" className="link" disabled={working} onClick={fromMenu(() => void reader.command("easier"))}>Easier</button>
                  <button type="button" className="link" disabled={working} onClick={fromMenu(() => void reader.command("harder"))}>Harder</button>
                  <label>I will speak
                    <select value={state.lang} onChange={(e) => reader.setLang(e.target.value as SpeechLang)}>
                      {SPEECH_LANGS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                    </select>
                  </label>
                </div>
              </div>
            </details>
          </div>
        </div>
        {written && !listening && <button type="submit" className="send" aria-label="Send" disabled={working}><SendIcon /></button>}
      </form>
    </div>
  );
}
