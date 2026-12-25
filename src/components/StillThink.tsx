"use client";

import { useState, type FormEvent } from "react";
import { langOfText } from "@/lib/client/levels";
import { copyText, type Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { By } from "./By";
import { TalkButton } from "./TalkButton";

/** The last page. What the reader believed, the line that answered, and what they think now. Nobody is marked. */
export function StillThink({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  const t = state.words;
  const { belief, busy } = state;
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  if (!belief) return null;
  const { line } = belief;
  const listening = busy === "listening";
  const keep = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) reader.thinkNow(text);
  };
  const copy = async () => {
    const where = [line.author, line.title, t.page(line.page)].filter(Boolean).join(", ");
    const page = [`${t.before}: “${belief.text}”`, `${where}: “${line.passage}”`, `${t.after}: “${belief.after}”`].join("\n\n");
    setCopied(await copyText(page));
  };
  return (
    <section className="still" aria-label={t.stillThink}>
      {!belief.after && <h2>{t.stillThink}</h2>}
      <figure data-side="before"><figcaption>{t.before}</figcaption><blockquote lang={langOfText(belief.text, book.language)}>“{typeset(belief.text)}”</blockquote></figure>
      <figure data-side="book"><figcaption>{[line.author, t.page(line.page)].filter(Boolean).join(", ")}</figcaption><blockquote lang={line.language}>{/^\p{Ll}/u.test(line.passage) && "… "}{typeset(line.passage)}</blockquote></figure>
      {belief.after ? (
        <>
          <figure data-side="after"><figcaption>{t.after}</figcaption><blockquote lang={langOfText(belief.after, book.language)}>“{typeset(belief.after)}”</blockquote>{state.heard.trim() === belief.after && <By model="saaras" did="Heard" lang={t.lang} />}</figure>
          <div className="know-ways">
            <button type="button" className="link" onClick={() => void copy()}>{copied ? t.stateKept : t.copyPage}</button>
            <button type="button" className="link" onClick={() => reader.thinkNow("")}>{t.sayMore}</button>
          </div>
        </>
      ) : (
        <form onSubmit={keep}>
          <div className="know-field">
            {state.live && <TalkButton reader={reader} words={t} listening={listening} next={false} ready={busy === "idle" || listening} onPress={() => (listening ? reader.stopListening() : void reader.listen("think"))} />}
            {busy === "listening" || busy === "hearing" ? (
              <p role="status" data-heard={false}>{busy === "hearing" ? t.waiting.hearing : t.listening}</p>
            ) : (
              <textarea
                rows={2} value={text} maxLength={600} aria-label={t.stillThinkHint} placeholder={t.stillThinkHint} onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && keep(e)}
              />
            )}
            {text.trim() !== "" && busy === "idle" && <button type="submit" className="press">{t.keepIt}</button>}
          </div>
          {text.trim() === "" && busy === "idle" && <button type="button" className="link" onClick={() => reader.thinkNow(t.sameAsBefore)}>{t.sameAsBefore}</button>}
        </form>
      )}
    </section>
  );
}
