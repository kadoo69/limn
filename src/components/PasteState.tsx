"use client";

import { useState, type FormEvent } from "react";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";

/** For a save state copied on another day or another device. It waits quietly under the contents. */
export function PasteState({ reader, state }: { reader: Reader; state: ReaderState }) {
  const [refused, setRefused] = useState(false);
  const t = state.words;
  const paste = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = new FormData(e.currentTarget).get("state");
    setRefused(typeof text !== "string" || !reader.resumeFrom(text));
  };
  return (
    <details className="fold resume-paste">
      <summary>{t.pasteState}</summary>
      <form onSubmit={paste}>
        <input name="state" aria-label={t.pasteState} placeholder={t.pasteHere} autoComplete="off" spellCheck={false} />
        <button className="link" type="submit">{t.resume}</button>
      </form>
      {refused && <p role="alert">{t.notState}</p>}
    </details>
  );
}
