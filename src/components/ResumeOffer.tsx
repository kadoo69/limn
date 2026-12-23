"use client";

import { useState, type FormEvent } from "react";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";

/** Carry on from this browser, or from a save state copied on another day. */
export function ResumeOffer({ reader, state }: { reader: Reader; state: ReaderState }) {
  const [refused, setRefused] = useState(false);
  const paste = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = new FormData(e.currentTarget).get("state");
    setRefused(typeof text !== "string" || !reader.resumeFrom(text));
  };
  if (state.saved && state.saved.turn > 0) {
    return (
      <div className="resume">
        <p>You left this chapter after {state.saved.turn} {state.saved.turn === 1 ? "answer" : "answers"}.</p>
        <button type="button" className="link onward" onClick={() => reader.closeBook()}>Pick up there</button>
        <button type="button" className="link" onClick={reader.startOver}>Start over</button>
      </div>
    );
  }
  return (
    <details className="resume-paste">
      <summary>Resume from a save state</summary>
      <form onSubmit={paste}>
        <input name="state" aria-label="Save state" placeholder="Paste it here" autoComplete="off" spellCheck={false} />
        <button className="link" type="submit">Resume</button>
      </form>
      {refused && <p role="alert">That is not a save state for this chapter.</p>}
    </details>
  );
}
