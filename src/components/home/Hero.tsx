"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { animate, stagger } from "motion";
import type { Recording as RecordedRun } from "@/lib/client/reader";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { Cover } from "../Cover";
import { Engraving } from "../engravings";
import { OpenHalf } from "../OpenBook";
import { Recording } from "../Recording";
import weave from "../weave.webp";
import { HeroInk, still } from "./heroInk";
import s from "./Hero.module.css";
import { useQuiet } from "./quiet";
import { Recall } from "./Recall";
import { Checked, Said, VERDICTS } from "./Said";
import { Tryout, type TryState } from "./tryout";

interface Props { sample: BookGraph; page: BookGraph; played: BookGraph | null; recording: RecordedRun | null }

const TURN_MS = 1_350;
const isPhone = () => window.matchMedia("(max-width: 760px)").matches;

/** Home's first screen is the product: one page to read, a book that shuts, and a line it opens to. */
export function Hero({ sample, page, played, recording }: Props) {
  const [tryout] = useState(() => new Tryout(page));
  const state = useSyncExternalStore(tryout.subscribe, tryout.getState, tryout.getState);
  const [watching, setWatching] = useState(false);
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const thread = useRef<SVGSVGElement>(null);
  const ink = useRef<HeroInk | null>(null);
  const arrived = useRef(false);
  const { phase, focus, marks, mode } = state;
  const shut = phase === "recalling" || phase === "weighing";

  useQuiet(shut);
  useEffect(() => tryout.mount(), [tryout]);
  useEffect(() => {
    if (!root.current || !light.current || !thread.current) return;
    const pen = new HeroInk(root.current, light.current, thread.current);
    ink.current = pen;
    const watcher = new ResizeObserver(() => pen.refresh());
    watcher.observe(root.current);
    return () => {
      watcher.disconnect();
      pen.settle(true);
      ink.current = null;
    };
  }, [watching]);

  // The light goes where the work is: Talk while the book is shut, the line once it is open.
  useEffect(() => {
    if (!shut) {
      arrived.current = false;
      if (phase === "reading") ink.current?.settle(true);
      return;
    }
    const talk = root.current?.querySelector<HTMLElement>("[data-talk-light]");
    if (talk?.offsetParent) void ink.current?.lend(talk);
    if (isPhone()) stage.current?.scrollIntoView({ block: "start" });
  }, [shut, phase]);

  useEffect(() => {
    if (phase !== "shown") return;
    const first = !arrived.current;
    const timer = setTimeout(() => {
      arrived.current = true;
      const from = isPhone() ? null : (stage.current?.querySelector("[data-thread-from]") ?? null);
      const verdict = marks.find((m) => m.node.id === focus)?.verdict;
      const lines = focus ? [focus] : mode === "unscored" ? [] : marks.map((m) => m.node.id);
      void ink.current?.mark(lines, verdict === "differs" || verdict === "missed" ? "pen" : "ink", from, !first);
    }, first && !still() ? TURN_MS : 60);
    return () => clearTimeout(timer);
  }, [phase, focus, marks, mode]);

  /** The words lift off the page as the cover comes over them. */
  const shutBook = (aboutId: string | null = null) => {
    const words = Array.from(stage.current?.querySelectorAll<HTMLElement>("[data-word]") ?? []);
    if (!still() && phase === "reading") {
      void animate(words, { opacity: [1, 0], y: [0, -20], x: [0, 6] }, { duration: 0.5, delay: stagger(0.006), ease: "easeIn" })
        .finished.then(() => setTimeout(() => words.forEach((w) => (w.style.cssText = "")), 900));
    }
    tryout.close(aboutId);
  };
  const watch = () => {
    if (!recording) return void tryout.playExample();
    tryout.open();
    setWatching(true);
  };

  if (watching && recording && played) return <Recording book={played} recording={recording} onLeave={() => setWatching(false)} />;
  return (
    <section className={s.hero} ref={root} data-phase={phase}>
      <div className={s.head}>
        <h1>Close the book, and say <em>what you remember.</em></h1>
        <p>Say it in Hindi, English or a mix. Limn opens the book at the exact line you missed.<span>Built on Sarvam</span></p>
      </div>
      <div className={s.stage} ref={stage}>
        <div className={s.spread}>
          <div className={s.shadow} />
          <div className={s.right}>
            <OpenHalf side="right" bookId={sample.id} />
            <Passage page={page} hidden={shut} focus={phase === "shown" ? focus : null} />
          </div>
          <div className={s.leaf}>
            <div className={s.front}>
              <Cover bookId={sample.id} title={["The Principles", "of Psychology"]} author="William James" lang="en-IN" weave={weave.src} width={490} height={620} />
            </div>
            <div className={s.back}>
              <OpenHalf side="left" bookId={sample.id} />
              {phase === "shown" ? <div className={s.saidPage}><Said state={state} onLook={tryout.look} /></div> : <TitlePage bookId={sample.id} />}
            </div>
          </div>
        </div>
        <svg ref={thread} className={s.thread} aria-hidden="true" />
        <Recall tryout={tryout} state={state} shut={shut} />
      </div>
      {phase === "shown" && <div className={s.saidBelow}><Said state={state} onLook={tryout.look} /></div>}
      <Controls state={state} recorded={recording !== null} chapter={`/read/${sample.id}`} onShut={shutBook} onOpen={tryout.open} onWatch={watch} />
      <p className="unseen" role="status">{announce(state)}</p>
      <div ref={light} className={s.light} aria-hidden="true"><i /><b /></div>
    </section>
  );
}

function announce({ phase, marks, focus, mode }: TryState): string {
  if (phase === "weighing") return "Reading your answer against the page";
  if (phase !== "shown" || mode === "unscored") return "";
  const summary = marks.map((m) => `${m.node.title}: ${VERDICTS[m.verdict]}.`).join(" ");
  const line = marks.find((m) => m.node.id === focus);
  return line ? `${summary} The page says: ${line.node.verbatimPassage}` : summary;
}

/** The one page. Each line is its own element, so the pen can find it. */
function Passage({ page, hidden, focus }: { page: BookGraph; hidden: boolean; focus: string | null }) {
  return (
    <div className={s.passage} aria-hidden={hidden} data-focused={Boolean(focus)}>
      <p className={s.running}>William James on habit</p>
      {page.nodes.map((node, i) => {
        const text = typeset(node.verbatimPassage);
        return (
          <p key={node.id} data-lit={node.id === focus}>
            {i === 0 && <span className={s.initial} data-word>{text[0].toUpperCase()}</span>}
            <span data-line={node.id}>
              {(i === 0 ? text.slice(1) : text).split(" ").map((word, w, all) => <span key={w}><span data-word className={s.word}>{word}</span>{w < all.length - 1 && " "}</span>)}
            </span>
            {i === page.nodes.length - 1 && <span data-word className={s.word}>&nbsp;…</span>}
          </p>
        );
      })}
      <p className={s.folio}>pages {[...new Set(page.nodes.map((n) => n.pageNumber))].join(" and ")}</p>
    </div>
  );
}

function TitlePage({ bookId }: { bookId: string }) {
  return (
    <svg className={s.titlePage} viewBox="0 0 500 620" aria-hidden="true">
      <text x="244" y="112" textAnchor="middle" fontSize="19">IV</text>
      <text x="244" y="170" textAnchor="middle" fontSize="60" letterSpacing="-1.900">Habit</text>
      <g transform="translate(133 226) scale(0.74)"><Engraving bookId={bookId} line="#4a372c" accent="#c93c18" /></g>
      <text x="244" y="526" textAnchor="middle" fontSize="18" fontStyle="italic">William James, 1890</text>
    </svg>
  );
}

interface ControlProps { state: TryState; recorded: boolean; chapter: string; onShut: (id?: string | null) => void; onOpen: () => void; onWatch: () => void }

/** One filled button at a time: the next thing to do. */
function Controls({ state, recorded, chapter, onShut, onOpen, onWatch }: ControlProps) {
  const { phase, mode, live, focus, calls } = state;
  const watch = recorded ? "Watch a recorded session" : "Watch an example";
  if (phase === "reading" && live === false) {
    return (
      <div className={s.controls} data-first>
        <button type="button" className="press" onClick={onWatch}>{watch}</button>
        <button type="button" className="link" onClick={() => onShut()}>Close the book</button>
        <p>Live marking is off, because this copy has no Sarvam key.</p>
      </div>
    );
  }
  if (phase === "reading") {
    return (
      <div className={s.controls} data-first>
        <button type="button" className="press" onClick={() => onShut()}>Close the book</button>
        <button type="button" className="link" onClick={onWatch}>{watch}</button>
      </div>
    );
  }
  if (phase !== "shown") return <div className={s.controls} data-chrome><button type="button" className="link" onClick={onOpen}>{mode === "example" ? "Stop the example" : "Read the page again"}</button></div>;
  if (mode === "example" && live === false) {
    return (
      <div className={s.controls}>
        <Link className="press" href={chapter}>Read a whole chapter</Link>
        <button type="button" className="link" onClick={onOpen}>Back to the page</button>
        <p>We wrote this answer and its scores to show the idea. This copy has no Sarvam key, so your own answers are not marked.</p>
      </div>
    );
  }
  if (mode === "example") {
    return (
      <div className={s.controls}>
        <button type="button" className="press" onClick={onOpen}>Now try it yourself</button>
        <Link className="link onward" href={chapter}>Do this with a whole chapter</Link>
        <p>We wrote this answer and its scores to show the idea. In your turn, Sarvam Prism scores what you say.</p>
      </div>
    );
  }
  return (
    <div className={s.controls}>
      <Link className="press" href={chapter}>Do this with a whole chapter</Link>
      <button type="button" className="link" onClick={() => (focus ? onShut(focus) : onOpen())}>{focus ? "Close it and answer that one" : "Start again"}</button>
      {calls.length > 0 && <div><Checked calls={calls} /></div>}
    </div>
  );
}
