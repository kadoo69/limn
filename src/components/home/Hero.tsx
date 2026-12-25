"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { styleEffect, transformValue } from "motion";
import { keepBelief } from "@/lib/client/belief";
import { labelOf, LAST_FIRST, readLast, watchLast, wayTo, whereOf, type LastRead } from "@/lib/client/lastRead";
import { langOfText, SPEECH_LANGS } from "@/lib/client/levels";
import { typeset } from "@/lib/client/typeset";
import type { SpeechLang } from "@/lib/types";
import clouds from "./art/clouds.webp";
import { Asking, MAX_BELIEF, type AskState, type Reply } from "./asking";
import { nameOf } from "./bindings";
import { callOut } from "./called";
import { CityPicture } from "./CityPicture";
import { excerpt } from "./excerpt";
import { hand } from "./hand";
import s from "./Hero.module.css";
import { still } from "./still";
import { whatWaits } from "./waiting";
import { Written } from "./Written";

const langOf = (text: string) => langOfText(text, "en-IN").slice(0, 2);
const sides = (kind: Reply["kind"]) => (kind === "against" ? "disagrees" : "agrees");
/** A long line is set smaller, so any answer fits the screen without scrolling. */
const sizeOf = (passage: string) => (passage.length < 80 ? "large" : passage.length < 150 ? "middle" : passage.length < 250 ? "small" : "least");

/** A belief we put to the shelf, and the line it chose. */
export interface First { said: string; reply: Reply }

/** Home's first screen. At rest there is one line to write on. What the reader says goes onto a sheet of paper, a window lights in the city, and the writer of that book answers. Our own example plays only for somebody who asks to see it. */
export function Hero({ first, children }: { first: First; children: ReactNode }) {
  const [asking] = useState(() => new Asking());
  const state = useSyncExternalStore(asking.subscribe, asking.getState, asking.getServerState);
  const last = useSyncExternalStore(watchLast, readLast, () => null);
  const [example, setExample] = useState<"playing" | "shown" | null>(null);
  const root = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const { phase, said, replies } = state;
  // Somebody with a book open finds it here, and the shelf is one step behind it.
  const [turned, setTurned] = useState(false);
  const back = last !== null && !turned;
  const own = said !== "" && !back;
  const reply = own ? replies[0] : example ? first.reply : undefined;
  const paper = own || example !== null;

  // LAST_FIRST has already told the page. This keeps it true when somebody comes here from inside a book.
  useLayoutEffect(() => void document.documentElement.toggleAttribute("data-back", last !== null), [last]);
  useEffect(() => asking.mount(), [asking]);
  // Fallback for Safari versions without field-sizing: content.
  useEffect(() => {
    const el = field.current;
    if (!el || (typeof CSS !== "undefined" && CSS.supports("field-sizing", "content"))) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [state.text]);

  // The evening over the city stands still while nobody can see it.
  useEffect(() => {
    const here = root.current;
    if (!here) return;
    const watch = new IntersectionObserver(([entry]) => here.toggleAttribute("data-away", !entry.isIntersecting));
    watch.observe(here);
    return () => watch.disconnect();
  }, []);

  // Somebody who only starts to type writes on the line. Any key or press also shows how the example ends.
  useEffect(() => {
    const end = () => setExample((now) => now && "shown");
    const key = (e: globalThis.KeyboardEvent) => {
      end();
      const free = document.activeElement === document.body || document.activeElement === null;
      if (free && e.key.length === 1 && e.key !== " " && !e.metaKey && !e.ctrlKey && !e.altKey && window.scrollY < 80) field.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", end);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", end);
    };
  }, []);

  // The line they wrote on is gone, so the paper that took its place has the focus.
  useEffect(() => {
    if (paper) sheet.current?.focus({ preventScroll: true });
  }, [paper]);

  // The book that answers comes out of its row on the shelf, and the others that could have lean out.
  useEffect(() => {
    if (!own || !replies[0]) return;
    callOut(replies[0].line.bookId, replies.map(({ line }) => line.bookId));
    return () => callOut();
  }, [own, replies]);

  // A phone may have scrolled to the line above its keyboard. The answer comes up where it can be seen.
  useEffect(() => {
    if (phase === "sent" && sheet.current && sheet.current.getBoundingClientRect().top < 0) root.current?.scrollIntoView({ block: "start", behavior: still() ? "auto" : "smooth" });
  }, [phase]);

  const write = () => field.current?.focus({ preventScroll: true });
  const turn = () => {
    flushSync(() => setTurned(!turned));
    if (!turned) write();
  };
  const again = () => {
    flushSync(() => {
      setExample(null);
      asking.clear();
    });
    write();
  };
  const lean = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !root.current || still()) return;
    root.current.style.setProperty("--px", (e.clientX / window.innerWidth - 0.5).toFixed(3));
    root.current.style.setProperty("--py", (e.clientY / window.innerHeight - 0.5).toFixed(3));
  };
  const light = reply ? { bookId: reply.line.bookId, nodeId: reply.line.nodeId } : back ? { bookId: last.bookId } : null;

  return (
    <section ref={root} className={`${s.hero} ${hand}`} data-play={example === "playing" ? "" : undefined} data-turned={turned ? "" : undefined} onPointerMove={lean} aria-label="Ask the shelf">
      <span className={s.sky} aria-hidden="true" style={{ "--clouds": `url(${clouds.src})` } as CSSProperties}><i><b /><b /><b /><b /></i></span>
      <div className={s.words}>
        {children}
        <div aria-live="polite">
          {paper && (
            <div ref={sheet} className={s.sheet} tabIndex={-1}>
              {own ? <Own key={said} state={state} again={again} /> : (
                <div className={s.example} onAnimationEnd={(e) => (e.target as Element).matches("[data-last-in]") && setExample("shown")}>
                  <p className={s.who}>Somebody says</p>
                  <p className={s.belief}><Written text={first.said} /></p>
                  <Answer reply={first.reply} example><button type="button" className={`link ${s.quiet}`} onClick={again}>Now say what you believe</button></Answer>
                </div>
              )}
            </div>
          )}
        </div>
        {!paper && (
          <>
            <Back last={last} other={<button type="button" className={`link ${s.quiet}`} onClick={turn}>Or say something you believe</button>} />
            <Ask asking={asking} state={state} field={field}>
              {turned
                ? <button type="button" className={`link ${s.quiet}`} onClick={turn}>Back to your book</button>
                : <button type="button" className={`link ${s.quiet}`} onClick={() => setExample(still() ? "shown" : "playing")}>See {nameOf(first.reply.line)} answer “{first.said}”</button>}
            </Ask>
          </>
        )}
      </div>
      <div className={s.city} data-ribbon="city">
        <p className={s.motto}>Make your own memory palace</p>
        <CityPicture light={light} />
      </div>
      <script dangerouslySetInnerHTML={{ __html: LAST_FIRST }} />
    </section>
  );
}

/** The author, their exact words, and the way to them. In the example the way is only the name of the book, so the one thing to do is to write. */
function Answer({ reply: { kind, line }, said, example, children }: { reply: Reply; said?: string; example?: boolean; children?: ReactNode }) {
  const lang = line.language.slice(0, 2);
  const way = `/read/${line.bookId}?at=${encodeURIComponent(line.nodeId)}`;
  const from = <><cite lang={lang}>{line.title}</cite>, page {line.page}</>;
  return (
    <div className={s.answer}>
      <h2 className={s.who}><strong>{nameOf(line)}</strong> {sides(kind)}</h2>
      <blockquote className={s.line} lang={lang} data-size={sizeOf(line.passage)}>“{typeset(excerpt(line.passage))}”</blockquote>
      <div className={s.after} data-last-in>
        <p className={s.where}>{example ? <Link href={way}>{from}</Link> : from}</p>
        <p className={s.actions}>
          {!example && <Link className="press" href={way} onClick={() => said && keepBelief({ text: said, kind, line })}>Read on from here</Link>}
          {children}
        </p>
      </div>
    </div>
  );
}

/** What the reader said, and who answers. */
function Own({ state: { said, phase, replies, silent }, again }: { state: AskState; again(): void }) {
  const reply = replies[0];
  const other = <button type="button" className={`link ${s.quiet}`} onClick={again}>Say something else</button>;
  return (
    <div className={s.own}>
      <p className={s.who}>You said</p>
      <p className={s.belief} data-long={said.length > 46}><Written text={said} /></p>
      {/* Only a slow answer needs a word. */}
      {phase === "sent" && <p className={s.looking}>Looking along the shelf</p>}
      {reply && <Answer reply={reply} said={said}>{other}</Answer>}
      {silent && <><h2 className={s.silent}>No book on this shelf speaks to that yet. Try something about work, habit, freedom, time or money.</h2><p className={s.actions}>{other}</p></>}
    </div>
  );
}

/** Where the reader stopped, and what a friend has left further on. LAST_FIRST writes the words before React is here, and for anybody new they are never shown. */
function Back({ last, other }: { last: LastRead | null; other: ReactNode }) {
  const [waits, setWaits] = useState("");
  const bookId = last?.bookId;
  useEffect(() => {
    let here = true;
    if (bookId) void whatWaits(bookId).then((words) => here && setWaits(words));
    return () => void (here = false);
  }, [bookId]);
  return (
    <div className={`${s.sheet} ${s.back}`}>
      <h2 className={s.who} data-last="label" suppressHydrationWarning>{last ? labelOf(last) : ""}</h2>
      <blockquote className={s.line} data-size="middle" data-last="line" lang={last?.lang} suppressHydrationWarning>{last ? `“${last.line}”` : ""}</blockquote>
      <p className={s.where} data-last="where" suppressHydrationWarning>{last ? whereOf(last) : ""}</p>
      <p className={s.actions}>
        <Link className="press" data-last="go" href={last ? wayTo(last) : "/"} suppressHydrationWarning>Carry on</Link>
        {waits && <span className={s.waits}>{waits}</span>}
      </p>
      <p className={s.other}>{other}</p>
    </div>
  );
}

interface AskProps { asking: Asking; state: AskState; field: React.RefObject<HTMLTextAreaElement | null>; children: ReactNode }

/** The one line to write on. It stands on the evening itself, and paper comes only with an answer. children: the quiet link under it. */
function Ask({ asking, state: { phase, text, notice, live, lang }, field, children }: AskProps) {
  const lamp = useRef<HTMLElement>(null);
  // Eleven languages in ten scripts take longer to set than the rest of this page, so the list is made when somebody reaches for it.
  const [opened, setOpened] = useState(false);
  const open = () => setOpened(true);
  const [spoke, setSpoke] = useState(false);
  const listening = phase === "listening";
  const busy = phase === "sent" || phase === "hearing";
  const written = text.trim() !== "";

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
      className={s.ask} aria-busy={busy}
      onSubmit={(e) => {
        e.preventDefault();
        void asking.send();
      }}
    >
      <div className={s.row} data-tour="ask">
        <label className={s.field}>
          <span className="unseen">What do you believe?</span>
          <i aria-hidden="true" />
          <textarea
            ref={field} rows={1} maxLength={MAX_BELIEF} value={text} readOnly={listening || phase === "hearing"} spellCheck={false}
            placeholder={listening ? "I am listening" : phase === "hearing" ? "Writing down what you said" : "What do you believe?"} lang={langOf(text)}
            onChange={(e) => asking.type(e.target.value)} onKeyDown={keyed}
          />
        </label>
        <button type="button" className={`talk ${s.talk}`} disabled={busy || live === false} data-listening={listening} onClick={() => { setSpoke(true); if (listening) asking.stopListening(); else void asking.listen(); }}>
          <span className="lamp" aria-hidden="true"><i ref={lamp} /><b /></span>
          <span className="talk-word">{listening ? "Done" : "Say it"}</span>
        </button>
      </div>
      <p className={s.notice} role="status">{notice}</p>
      {/* What the moment needs, and only that. */}
      <div className={s.next}>
        {written && !listening ? <button type="submit" className="press" disabled={busy}>See who answers</button>
          : listening || phase === "hearing" || (spoke && notice) ? (
            <label className={s.lang}>I am speaking
              <select value={lang} disabled={phase === "hearing"} onPointerEnter={open} onPointerDown={open} onFocus={open} onChange={(e) => asking.setLang(e.target.value as SpeechLang)}>
                {SPEECH_LANGS.map((l) => (opened || l.value === lang) && <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
            </label>
          ) : children}
      </div>
    </form>
  );
}