"use client";

import { useEffect, useRef, type FormEvent } from "react";
import { nodeById, pageLabel } from "@/lib/client/levels";
import type { Reader } from "@/lib/client/reader";
import type { PageNote, ReaderState } from "@/lib/client/readerState";
import { passedIn } from "@/lib/client/passed";
import { isStory } from "@/lib/client/story";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { By } from "./By";
import { CloseIcon, MicIcon, SendIcon } from "./icons";
import { NoteIcon } from "./notes/icons";
import { Translate } from "./Translate";

interface Props { book: BookGraph; reader: Reader; state: ReaderState; note: PageNote; text: string }

/** Opens under the paragraph the reader picked: ask by voice or typing, or read it in another language. */
export function PassageNote({ book, reader, state, note, text }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const t = state.words;
  const listening = state.busy === "listening";
  useEffect(() => {
    // Focus without a jump, and without raising the keyboard on a phone.
    if (window.matchMedia("(hover: hover)").matches) field.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);

  const ask = (e: FormEvent) => {
    e.preventDefault();
    void reader.askAboutPassage(field.current?.value.trim() || t.whatMeans);
  };
  const close = () => {
    reader.stopListening();
    reader.dispatch({ type: "note", note: null });
  };
  const story = isStory(book);
  const linked = nodeById(book, note.relatedNodeId);
  // A place in a story that has not been read yet would give away what is coming.
  const related = story && linked && !passedIn(book.id).includes(linked.id) ? null : linked;
  const quiz = note.wantsQuiz && !story;

  return (
    <div className="note" ref={box} onKeyDown={(e) => e.key === "Escape" && close()}>
      <button type="button" className="round detail-close" aria-label={t.close} onClick={close}><CloseIcon /></button>
      <p className="note-quote" lang={book.language}>{typeset(note.quote)}</p>
      {note.status !== "answered" && (
        <form className="note-ask" onSubmit={ask}>
          <button
            type="button" className="round" disabled={!state.live} aria-pressed={listening}
            aria-label={listening ? t.stopAndAsk : t.askAloud}
            onClick={() => (listening ? reader.stopListening() : void reader.listen("note"))}
          >
            <MicIcon />
          </button>
          <input ref={field} disabled={!state.live || note.status === "asking"} maxLength={400} aria-label={t.yourQuestion} placeholder={listening ? t.listeningShort : t.whatMeans} />
          <button type="submit" className="send" aria-label={t.ask} disabled={!state.live || note.status === "asking"}><SendIcon /></button>
        </form>
      )}
      <div aria-live="polite">
        {note.status === "asking" && <p className="quiet">{state.slow ? t.stillWorking : t.looking}</p>}
        {state.live === false && <p className="quiet">{t.answersOff}</p>}
        {state.notice && <p>{state.notice}</p>}
        {note.status === "answered" && (
          <>
            <p className="quiet">{note.question}</p>
            <p className="note-answer">{typeset(note.lines.join(" "))}</p>
            {!story && state.checks.author === "planner" && <By model="105b" did="Answered" lang={t.lang} />}
          </>
        )}
      </div>
      <div className="detail-tools">
        <button
          type="button" className="link" onClick={(e) => {
            const { left, top } = e.currentTarget.getBoundingClientRect();
            reader.newSticky({ x: left, y: top });
          }}
        >
          <NoteIcon />{t.stickHere}
        </button>
        {note.status === "answered" && related && (
          <button type="button" className="link onward" onClick={() => (quiz ? reader.review([related.id]) : reader.openAt(related.id))}>
            {quiz ? t.closeAndAsk(related.title) : t.showOn([related.title, pageLabel(related, t)].filter(Boolean).join(", "))}
          </button>
        )}
        {state.live && <Translate reader={reader} state={state} source={book.language} id={`paragraph-${note.paragraph}`} text={text} />}
      </div>
    </div>
  );
}
