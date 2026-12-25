"use client";

import { useEffect, useRef } from "react";
import { desk, type AddState, type Source } from "@/lib/client/addChapter";
import { MAX_CHARS, minutesOf } from "@/lib/client/chapter";
import { Details } from "./Details";
import { SceneTop } from "./SceneTop";
import s from "./add.module.css";

export function PastedText({ state, source, live }: { state: AddState; source: Extract<Source, { kind: "text" }>; live: boolean | null }) {
  const { text } = source;
  const sheet = useRef<HTMLTextAreaElement>(null);
  // An empty sheet is there to be pasted into, so the caret waits on it.
  useEffect(() => {
    if (!sheet.current?.value && window.matchMedia("(hover: hover) and (pointer: fine)").matches) sheet.current?.focus({ preventScroll: true });
  }, []);
  const words = text.match(/\S+/g)?.length ?? 0;
  const minutes = minutesOf(words);
  return (
    <section className={s.choose} aria-label="Your text">
      <SceneTop
        title={words ? `${words.toLocaleString("en-IN")} words` : "Paste a chapter, or your notes"}
        line={text.length > MAX_CHARS ? `Too much for one chapter. Keep it under ${MAX_CHARS.toLocaleString("en-IN")} characters.` : words ? `About ${minutes} ${minutes === 1 ? "minute" : "minutes"} of reading` : "Up to about 60 pages at a time"}
        other="Use a file"
      />
      <div className={s.pick}>
        <textarea
          ref={sheet} className={s.sheet} value={text} lang={state.language} aria-label="Your text" placeholder="Paste it here" spellCheck={false}
          onChange={(e) => desk.setText(e.target.value)}
        />
        <Details state={state} live={live} action="Make it a book" sends={words ? "This text goes to Sarvam 105B, which finds its parts and key lines. The chapter itself is kept in this browser." : "Nothing is sent until you ask for the questions."} ready={words > 0} />
      </div>
    </section>
  );
}
