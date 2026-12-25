"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import { styleEffect, transformValue } from "motion";
import { keepBelief } from "@/lib/client/belief";
import { langOfText, SPEECH_LANGS } from "@/lib/client/levels";
import { typeset } from "@/lib/client/typeset";
import { labelOf, LAST_FIRST, readLast, watchLast, wayTo, whereOf, type LastRead } from "@/lib/client/lastRead";
import { SAYINGS } from "@/lib/sayings";
import type { BookLine, SpeechLang } from "@/lib/types";
import s from "./Answer.module.css";
import { Asking, MAX_BELIEF, WORD_MS, type AskState, type Reply } from "./asking";
import { nameOf } from "./bindings";
import { callOut } from "./called";
import { Desk } from "./Desk";
import { excerpt } from "./excerpt";
import { hand } from "./hand";
import { Ink } from "./ink";

const isPhone = () => window.matchMedia("(max-width: 900px)").matches;
const langOf = (text: string) => langOfText(text, "en-IN").slice(0, 2);

/** What was said, and the line that answered it, for the page to open on. */
export interface First { said: string; line: BookLine }

/** Home's first screen: an open pop-up book. You write on its upright page, and the writer who answers stands up at the desk beside your words. */
export function Answer({ first }: { first: First | null }) {
  const [asking] = useState(() => new Asking());
  const state = useSyncExternalStore(asking.subscribe, asking.getState, asking.getServerState);
  const page = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const written = useRef<HTMLParagraphElement>(null);
  const ink = useRef<Ink | null>(null);
  const { phase, replies, at } = state;
  const last = useSyncExternalStore(watchLast, readLast, () => null);
  const asks = phase !== "answered" && phase !== "silent";

  // LAST_FIRST has already told the page. This keeps it true when somebody comes here from inside a book.
  useLayoutEffect(() => void document.documentElement.toggleAttribute("data-back", last !== null), [last]);
  const rise = useCallback((line: HTMLElement) => void ink.current?.rise(line), []);

  useEffect(() => {
    if (!canvas.current) return;
    const drawn = new Ink(canvas.current);
    ink.current = drawn;
    const idle = setTimeout(() => drawn.warm(), 400);
    const words = () => written.current!;
    const leave = asking.mount({ sink: () => drawn.sink(words()), surface: () => drawn.surface(words()), release: () => drawn.release() });
    return () => {
      clearTimeout(idle);
      leave();
      drawn.stop();
    };
  }, [asking]);

  // The book that answers comes out of the row under the page, and the others that could have lean out.
  useEffect(() => {
    if (phase !== "answered") return;
    callOut(replies[at].line.bookId, replies.map(({ line }) => line.bookId));
    return () => callOut();
  }, [phase, replies, at]);

  // A phone may have scrolled down to the sayings. The answer comes up at the top of the page.
  useEffect(() => {
    if (phase === "sent" && isPhone()) page.current?.scrollIntoView({ block: "start" });
  }, [phase]);

  return (
    <section className={`${s.scene} ${hand}`} aria-label={last ? "Carry on reading" : "Ask the shelf"}>
      <div className={s.book} ref={page}>
        <span className={s.upright} aria-hidden="true" />
        <span className={s.flat} aria-hidden="true"><i /></span>
        <Desk
          className={s.room} first={asks} last={asks ? last : null} lit={phase === "sent" || phase === "answered" || last !== null}
          writer={phase === "answered" ? replies[at].line : phase === "silent" || last ? null : (first?.line ?? null)}
        />
        <canvas ref={canvas} className={s.ink} aria-hidden="true" />
        {phase === "answered" ? <Answered key={at} rise={rise} asking={asking} state={state} reply={replies[at]} />
          : phase === "silent" ? <Silent asking={asking} text={state.text} />
            : <Ask asking={asking} state={state} written={written} first={first} last={last} />}
      </div>
      <script dangerouslySetInnerHTML={{ __html: LAST_FIRST }} />
    </section>
  );
}

/** Where the reader stopped. LAST_FIRST writes the words before React is here, and for anybody new they are never shown. */
function Back({ last }: { last: LastRead | null }) {
  return (
    <div className={s.back}>
      <p data-last="label" suppressHydrationWarning>{last ? labelOf(last) : ""}</p>
      <h1 className={s.line} data-size="middle" data-last="line" lang={last?.lang} suppressHydrationWarning>{last ? `“${last.line}”` : ""}</h1>
      <p className={s.on}><Link className="press" data-last="go" href={last ? wayTo(last) : "/"} suppressHydrationWarning>Carry on</Link><span data-last="where" suppressHydrationWarning>{last ? whereOf(last) : ""}</span></p>
    </div>
  );
}

function Ask({ asking, state, written, first, last }: { asking: Asking; state: AskState; written: RefObject<HTMLParagraphElement | null>; first: First | null; last: LastRead | null }) {
  const { phase, text, penned, notice, live, lang } = state;
  const field = useRef<HTMLTextAreaElement>(null);
  const lamp = useRef<HTMLElement>(null);
  // Eleven languages in ten scripts take longer to set than the rest of this page, so the list is made when somebody reaches for it.
  const [opened, setOpened] = useState(false);
  const open = () => setOpened(true);
  const listening = phase === "listening";
  const sent = phase === "sent";
  const busy = sent || phase === "hearing";

  // Someone with a keyboard can start writing at once. On a phone that would throw a keyboard over the page.
  useEffect(() => {
    if (phase !== "writing" || readLast() || window.scrollY > 40 || location.hash || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    field.current?.focus({ preventScroll: true });
  }, [phase]);
  useEffect(() => {
    if (!lamp.current) return;
    return styleEffect(lamp.current, { scale: transformValue(() => 1 + 0.4 * asking.volume.get()) });
  }, [asking]);

  const keyed = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    void asking.send();
  };

  return (
    <form
      className={s.ask} data-sent={sent}
      onSubmit={(e) => {
        e.preventDefault();
        void asking.send();
      }}
    >
      <div className={s.words}>
        <div className={s.lead}>
          {first && <><p className={s.who}>Someone said</p><p className={s.said}>{first.said}</p><p className={s.who}><strong>{nameOf(first.line)}</strong> answered</p></>}
          <h1>{first ? `“${typeset(first.line.passage)}”` : "Tell it something you believe."}</h1>
          {first && <p className={s.by}><span><cite lang={first.line.language.slice(0, 2)}>{first.line.title}</cite>, page {first.line.page}</span><Link className="link onward" href={`/read/${first.line.bookId}?at=${encodeURIComponent(first.line.nodeId)}`}>Read on from here</Link></p>}
        </div>
        <Back last={last} />
        <div className={s.field}>
          <p ref={written} className={s.written} lang={langOf(text)} data-penned={penned} aria-hidden="true">
            {text.split(/(\s+)/).map((word, i) => (/\S/.test(word) ? <span key={i} style={{ "--i": `${(i / 2) * WORD_MS}ms` } as CSSProperties}>{word}</span> : word))}
            {/* The field ends one line lower after a break, and so must its double. */}
            {text.endsWith("\n") && <br />}
          </p>
          <textarea
            ref={field} rows={1} maxLength={MAX_BELIEF} value={text} readOnly={listening || busy} spellCheck={false}
            aria-label="Something you believe" placeholder={listening ? "" : "What do you believe?"} lang={langOf(text)}
            onChange={(e) => asking.type(e.target.value)} onKeyDown={keyed}
          />
        </div>
        <div className={s.tools} inert={sent}>
          <button type="button" className="talk" disabled={busy || live === false} data-listening={listening} onClick={() => (listening ? asking.stopListening() : void asking.listen())}>
            <span className="lamp" aria-hidden="true"><i ref={lamp} /><b /></span>
            <span className="talk-word">{listening ? "Done" : "Say it"}</span>
          </button>
          <label className={s.lang}><span className="unseen">I will speak</span>
            <select value={lang} disabled={listening || busy} onPointerEnter={open} onPointerDown={open} onFocus={open} onChange={(e) => asking.setLang(e.target.value as SpeechLang)}>
              {SPEECH_LANGS.map((l) => (opened || l.value === lang) && <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
          </label>
          {text.trim() !== "" && !listening && phase !== "hearing" && <button type="submit" className={`press ${s.send}`}>See who answers</button>}
        </div>
        <p className={s.notice} role="status">{listening ? "Listening. Stop for a moment when you are done." : phase === "hearing" ? "Writing down what you said" : notice}</p>
        {/* Only a slow answer needs a word. */}
        {sent && <p className={s.looking} role="status">Looking along the shelf</p>}
      </div>
      <aside className={s.margin} aria-labelledby="sayings" inert={sent}>
        <p id="sayings">Or take one that people say</p>
        <ul>
          {SAYINGS.map((said) => <li key={said}><button type="button" lang={langOf(said)} disabled={busy || listening} onClick={() => void asking.send(said)}>{said}</button></li>)}
        </ul>
      </aside>
    </form>
  );
}

/** A long line is set smaller, so any answer fits the page without scrolling. */
const sizeOf = (passage: string) => (passage.length < 130 ? "large" : passage.length < 230 ? "middle" : passage.length < 340 ? "small" : "least");
const sides = (kind: Reply["kind"]) => (kind === "against" ? "disagrees" : "agrees");

function Answered({ rise, asking, state, reply: { kind, line } }: { rise: (line: HTMLElement) => void; asking: Asking; state: AskState; reply: Reply }) {
  const passage = useRef<HTMLParagraphElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { text, replies, at, passed } = state;
  const lang = line.language.slice(0, 2);
  const others = replies.flatMap((other, i) => (i === at || passed.includes(i) ? [] : [{ ...other, i }]));

  // Before the first paint, so the line is never seen before it rises.
  useLayoutEffect(() => {
    if (!passage.current) return;
    passage.current.dataset.inked = "";
    rise(passage.current);
    heading.current?.focus({ preventScroll: true });
  }, [rise]);

  return (
    <article className={s.answer}>
      <div className={`${s.words} ${s.reply}`}>
        <p className={s.who}>You said</p>
        <p className={s.yours}><span lang={langOf(text)}>{text}</span></p>
        <h1 ref={heading} className={s.who} tabIndex={-1}><strong>{nameOf(line)}</strong> {sides(kind)} with you</h1>
        <blockquote><p ref={passage} className={s.line} lang={lang} data-size={sizeOf(line.passage)}>“{typeset(excerpt(line.passage))}”</p></blockquote>
        <div className={s.after}>
          <p><cite lang={lang}>{line.title}</cite>{line.year && `, ${line.year}`}, page {line.page}</p>
          <div className={s.actions}>
            <Link className="press" href={`/read/${line.bookId}?at=${encodeURIComponent(line.nodeId)}`} onClick={() => keepBelief({ text, kind, line })}>Read on from here</Link>
            <button type="button" className="link" onClick={() => asking.again(false)}>Say something else</button>
            <button type="button" className={`link ${s.quiet}`} onClick={asking.missed}>That is not what I meant</button>
          </div>
        </div>
      </div>
      {others.length > 0 && (
        <aside className={s.margin} aria-label="Other books that speak to this">
          <ul>
            {others.map((other) => <li key={other.i}><button type="button" className={s.other} onClick={() => asking.show(other.i)}><span>{nameOf(other.line)} {sides(other.kind)} with you</span></button></li>)}
          </ul>
        </aside>
      )}
    </article>
  );
}

function Silent({ asking, text }: { asking: Asking; text: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <article className={s.answer}>
      <div className={`${s.words} ${s.reply}`}>
        <p className={s.who}>You said</p>
        <p className={s.yours}><span lang={langOf(text)}>{text}</span></p>
        <h1 ref={heading} tabIndex={-1} className={s.silent}>No book on this shelf speaks to that yet. Try something about work, habit, freedom, time or money.</h1>
        <div className={s.actions}>
          <button type="button" className="press" onClick={() => asking.again(false)}>Say something else</button>
          <button type="button" className="link" onClick={() => asking.again(true)}>Change my words</button>
        </div>
      </div>
    </article>
  );
}
