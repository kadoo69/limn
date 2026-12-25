"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { styleEffect, transformValue } from "motion";
import { keepBelief } from "@/lib/client/belief";
import { LAST_FIRST, readLast, watchLast, wayTo, whereOf, type LastRead } from "@/lib/client/lastRead";
import { langOfText, SPEECH_LANGS } from "@/lib/client/levels";
import { typeset } from "@/lib/client/typeset";
import { SAYINGS } from "@/lib/sayings";
import { By } from "@/components/By";
import { MicIcon } from "@/components/icons";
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

/** Five birds folded from paper, that cross the sky behind the city one after another. */
const BIRDS = (
  <u className={s.flock}>
    {[0, 1, 2, 3, 4].map((i) => (
      <svg key={i} viewBox="0 0 36 28">
        <path d="M17 15 24 14 23 2Z" opacity="0.62" />
        <path d="M2 17 24 12.6 34 14.6 25 18.4 13 18.6Z" />
        <path d="M11 16 22 14.4 11 0.5Z" opacity="0.84" />
      </svg>
    ))}
  </u>
);

/** Where somebody new begins: not a cover, but the first page itself. */
const START = { href: "/read/seneca-shortness-of-life?start", where: "On the Shortness of Life, by Seneca" };

/** Home's first screen. One thing to press opens a book, for somebody who comes back at the line where they stopped. Under it is a line to write on: what the reader says goes onto a sheet of paper, a window lights in the city, and the writer of that book answers. The city is the way to the palace. */
export function Hero({ children }: { children: ReactNode }) {
  const [asking] = useState(() => new Asking());
  const state = useSyncExternalStore(asking.subscribe, asking.getState, asking.getServerState);
  const last = useSyncExternalStore(watchLast, readLast, () => null);
  /** The picture with every window lit is fetched when somebody first moves over the page. */
  const [warm, setWarm] = useState(false);
  const root = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const { phase, said, replies } = state;
  const own = said !== "";
  const reply = replies[0];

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

  // Somebody who only starts to type writes on the line.
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      const free = document.activeElement === document.body || document.activeElement === null;
      if (free && e.key.length === 1 && e.key !== " " && !e.metaKey && !e.ctrlKey && !e.altKey && window.scrollY < 80) field.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  // The line they wrote on is gone, so the paper that took its place has the focus.
  useEffect(() => {
    if (own) sheet.current?.focus({ preventScroll: true });
  }, [own]);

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

  const again = () => {
    flushSync(() => asking.clear());
    field.current?.focus({ preventScroll: true });
  };
  const lean = (e: PointerEvent) => {
    setWarm(true);
    if (e.pointerType !== "mouse" || !root.current || still()) return;
    root.current.style.setProperty("--px", (e.clientX / window.innerWidth - 0.5).toFixed(3));
    root.current.style.setProperty("--py", (e.clientY / window.innerHeight - 0.5).toFixed(3));
  };
  const light = reply ? { bookId: reply.line.bookId, nodeId: reply.line.nodeId } : last ? { bookId: last.bookId } : null;

  return (
    <section ref={root} className={`${s.hero} ${hand}`} onPointerMove={lean} aria-label="Begin">
      <span className={s.sky} aria-hidden="true" style={{ "--clouds": `url(${clouds.src})` } as CSSProperties}><i><b /><b /><b /><b />{BIRDS}</i></span>
      <div className={s.words}>
        {children}
        <div aria-live="polite">
          {own && <div ref={sheet} className={s.sheet} tabIndex={-1}><Own key={said} state={state} again={again} say={(text) => void asking.send(text)}><Ask asking={asking} state={state} field={field} /></Own></div>}
        </div>
        {!own && (
          <>
            <Begin last={last} />
            <Ask asking={asking} state={state} field={field} />
          </>
        )}
      </div>
      <div className={s.city} data-ribbon="city">
        <Link className={s.palace} href="/palace" data-tour="city" onFocus={() => setWarm(true)} onTouchStart={() => setWarm(true)}>
          <CityPicture light={light} warm={warm} />
          <i className={s.hill} />
          <span className={s.motto}>Every idea you keep lights a window here. <b>See your palace</b></span>
        </Link>
      </div>
      <script dangerouslySetInnerHTML={{ __html: LAST_FIRST }} />
    </section>
  );
}

/** The author, their exact words, and the way to them. */
function Answer({ reply: { kind, line }, said, children }: { reply: Reply; said: string; children: ReactNode }) {
  const lang = line.language.slice(0, 2);
  const way = `/read/${line.bookId}?at=${encodeURIComponent(line.nodeId)}`;
  return (
    <div className={s.answer}>
      <h2 className={s.who}><strong>{nameOf(line)}</strong> {sides(kind)}</h2>
      <blockquote className={s.line} lang={lang} data-size={sizeOf(line.passage)}>“{typeset(excerpt(line.passage))}”</blockquote>
      <div className={s.after}>
        <p className={s.where}><cite lang={lang}>{line.title}</cite>, page&nbsp;{line.page} <By model="prism" did="Matched" /></p>
        <p className={s.actions}>
          <Link className="press" href={way} onClick={() => keepBelief({ text: said, kind, line })}>Read on from here</Link>
          {children}
        </p>
      </div>
    </div>
  );
}

/** What the reader said, and who answers. When nobody can, the way on is right there: three beliefs that get an answer, and the line to write on (children). */
function Own({ state: { said, spoken, phase, replies, silent }, again, say, children }: { state: AskState; again(): void; say(text: string): void; children: ReactNode }) {
  const reply = replies[0];
  return (
    <div className={s.own}>
      <p className={s.who}>You said{spoken && <> <By model="saaras" did="Heard" /></>}</p>
      <p className={s.belief} data-long={said.length > 46}><Written text={said} /></p>
      {/* Only a slow answer needs a word. */}
      {phase === "sent" && <p className={s.looking}>Looking along the shelf</p>}
      {reply && <Answer reply={reply} said={said}><button type="button" className={`link ${s.quiet}`} onClick={again}>Say something else</button></Answer>}
      {silent && (
        <div className={s.silent}>
          <h2>No author here has written about that yet. They do have something to say to these:</h2>
          <ul>{SAYINGS.map((text) => <li key={text}><button type="button" className="link onward" onClick={() => say(text)}>{text}</button></li>)}</ul>
          {children}
        </div>
      )}
    </div>
  );
}

/** The one thing to press. LAST_FIRST writes the words of somebody who comes back before React is here. */
function Begin({ last }: { last: LastRead | null }) {
  const [waits, setWaits] = useState("");
  const bookId = last?.bookId;
  useEffect(() => {
    let here = true;
    if (bookId) void whatWaits(bookId).then((words) => here && setWaits(words));
    return () => void (here = false);
  }, [bookId]);
  return (
    <div className={s.begin}>
      <p className={s.welcome}>Welcome. Open a real book here, and it talks with you as you read.</p>
      <blockquote className={s.stopped} data-last="line" lang={last?.lang} suppressHydrationWarning>{last ? `“${last.line}”` : ""}</blockquote>
      <p className={s.start}>
        <Link className="press" data-last="go" href={last ? wayTo(last) : START.href} suppressHydrationWarning>{last ? "Carry on" : "Start reading"}</Link>
        <span data-last="where" suppressHydrationWarning>{last ? whereOf(last) : START.where}</span>
      </p>
      {waits && <p className={s.waits}>{waits}</p>}
    </div>
  );
}

/** Seen on the empty line. The shelf answers this one. */
const EXAMPLE = `For example: ${SAYINGS[1]}`;

interface AskProps { asking: Asking; state: AskState; field: React.RefObject<HTMLTextAreaElement | null> }

/** The one line to write on. It stands on the evening itself, and paper comes only with an answer. */
function Ask({ asking, state: { phase, text, notice, live, lang }, field }: AskProps) {
  const lamp = useRef<HTMLElement>(null);
  // Eleven languages in ten scripts take longer to set than the rest of this page, so the list is made when somebody reaches for it.
  const [opened, setOpened] = useState(false);
  const open = () => setOpened(true);
  const [spoke, setSpoke] = useState(false);
  const listening = phase === "listening";
  const busy = phase === "sent" || phase === "hearing";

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
        // With nothing written yet, the button leads to the line.
        if (text.trim() === "") field.current?.focus();
        else void asking.send();
      }}
    >
      <label htmlFor="belief" className={s.asks}>Or tell us something you think. An author here will agree or argue, in their own words.</label>
      <div className={s.row} data-tour="ask">
        <div className={s.field}>
          <i aria-hidden="true" />
          <textarea
            id="belief" ref={field} rows={1} maxLength={MAX_BELIEF} value={text} readOnly={listening || phase === "hearing"} spellCheck={false}
            placeholder={listening ? "I am listening" : phase === "hearing" ? "Writing down what you said" : EXAMPLE} lang={langOf(text)}
            onChange={(e) => asking.type(e.target.value)} onKeyDown={keyed}
          />
        </div>
        <button type="button" className={`talk ${s.talk}`} disabled={busy || live === false} data-listening={listening} onClick={() => { setSpoke(true); if (listening) asking.stopListening(); else void asking.listen(); }}>
          <span className={`lamp ${s.mic}`} aria-hidden="true"><i ref={lamp} />{listening ? <b /> : <MicIcon />}</span>
          <span className="talk-word">{listening ? "Done" : "Speak"}</span>
        </button>
      </div>
      <p className={s.notice} role="status">{notice}</p>
      {/* What the moment needs, and only that. */}
      <div className={s.next}>
        {!listening && phase !== "hearing" && <button type="submit" className={`press ${s.send}`} disabled={busy}>See who answers</button>}
        {(listening || phase === "hearing" || (spoke && notice)) && (
            <label className={s.lang}>I am speaking
              <select value={lang} disabled={phase === "hearing"} onPointerEnter={open} onPointerDown={open} onFocus={open} onChange={(e) => asking.setLang(e.target.value as SpeechLang)}>
                {SPEECH_LANGS.map((l) => (opened || l.value === lang) && <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
            </label>
          )}
      </div>
    </form>
  );
}