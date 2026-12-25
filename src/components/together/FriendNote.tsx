"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { isStory } from "@/lib/client/story";
import { langOfText } from "@/lib/client/levels";
import { MOST, TINTS } from "@/lib/client/stickies";
import type { Words } from "@/lib/client/words";
import type { Mate, PageNote } from "@/lib/together/types";
import type { Lang } from "@/lib/types";
import { By } from "../By";
import { hand } from "../home/hand";
import notes from "../notes/Notes.module.css";
import { keepCaret, takeHold } from "../notes/carry";
import { Grip } from "../notes/Grip";
import { Peel } from "../notes/Peel";
import type { Company, CompanyState } from "./company";
import { useMyLanguage, useSaid } from "./myLanguage";
import s from "./together.module.css";
import { foldsOf, Unfold } from "./Unfold";
import { Who } from "./Who";
import type { TogetherWords } from "./words";

/** From one word of a note to the next, as it is written out. */
const WORD_MS = 46;
const BEFORE_MS = 520;

/** "Hindi", for a page in English. */
const nameOf = (lang: Lang, page: string) => new Intl.DisplayNames([page], { type: "language" }).of(lang.slice(0, 2)) ?? lang;

const isStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Props { note: PageNote; mate: Mate; company: Pick<Company, "book" | "putNote" | "dropNote">; shared: Pick<CompanyState, "opened" | "mates" | "notes">; words: TogetherWords; away: boolean; /** The reader can put it somewhere else, for themselves only. */ movable?: Pick<Words, "moveNote" | "putNoteBack"> }

/** A friend's note. It lies folded, with their name on it, until the reader has read to its line. Then it opens by itself and is written out in their hand. */
export function FriendNote({ note, mate, company, shared, words: t, away, movable }: Props) {
  const opened = shared.opened.includes(note.id);
  const sheet = useRef<HTMLDivElement>(null);

  const [height, setHeight] = useState(0);
  /** Between two paragraphs it lies closed like a letter, as large as it will be, so the text never moves and no gap is left under it. */
  const [letter, setLetter] = useState(false);
  useLayoutEffect(() => {
    if (!sheet.current) return;
    const sizes = new ResizeObserver(([entry]) => {
      setHeight(Math.round(entry.borderBoxSize[0].blockSize));
      setLetter(entry.target.closest<HTMLElement>("[data-notes]")?.dataset.notes === "between");
    });
    sizes.observe(sheet.current);
    return () => sizes.disconnect();
  }, []);

  // It comes open while the reader is here. A note that was open before only lies there.
  const [was, setWas] = useState(opened);
  const [opening, setOpening] = useState(false);
  /** How long the writing has been going when the paper lies flat. Null when nothing is being written out. */
  const [since, setSince] = useState<number | null>(null);
  const began = useRef(0);
  if (opened !== was) {
    setWas(opened);
    if (opened && height > 0 && !isStill()) {
      setOpening(true);
      setSince(0);
    }
  }
  useEffect(() => {
    if (opening) began.current = performance.now();
  }, [opening]);

  const looks = langOfText(note.text, company.book.language);
  const mine = useMyLanguage(company.book.language);
  const said = useSaid(note, looks, mine, opened);
  const [side, setSide] = useState<"own" | "mine">(opened ? "mine" : "own");
  const [turning, setTurning] = useState(false);
  const shown = said === null ? "own" : side;
  const other = shown === "own" ? "mine" : "own";
  const turned = useRef(false);
  const turn = () => {
    if (turning || opening) return;
    turned.current = true;
    if (isStill()) setSide(other);
    else setTurning(true);
  };
  // The friend's own words come first. Once they have been written out, the note turns over to the reader's language by itself, once.
  const length = note.text.split(/\s+/).length;
  useEffect(() => {
    if (said === null || side === "mine" || turned.current || !opened) return;
    const timer = window.setTimeout(() => {
      turned.current = true;
      if (isStill()) setSide("mine");
      else setTurning(true);
    }, BEFORE_MS + length * WORD_MS + 1_900);
    return () => clearTimeout(timer);
  }, [said, side, opened, length]);

  const to = note.to === null ? null : (shared.mates.find((m) => m.notes.some((n) => n.id === note.to))?.name ?? "");
  const title = to === null ? mate.name : to === "" ? t.answersYou(mate.name) : t.answers(mate.name, to);
  const [answering, setAnswering] = useState(false);
  const answers = shared.notes.filter((n) => n.to === note.id);
  const face = (which: "own" | "mine", at: number | null) => (
    <div className={notes.friend}>
      <Who tint={mate.tint}>{title}</Who>
      {which === "own" ? <Written text={note.text} lang={looks} at={at} /> : <p className={s.print} lang={mine}>{said?.text}</p>}
      {which === "mine" && said?.by && !isStory(company.book) && <By model={said.by} did="Translated" lang={t.lang} />}
      {said !== null && (
        <button type="button" className={s.turn} onClick={turn}>
          <small>{t.from(nameOf(said.from, t.lang))}</small>
          <span>{which === "mine" ? t.ownWords(mate.name) : t.backTo(nameOf(mine, t.lang))}</span>
        </button>
      )}
      {answers.length === 0 && <button type="button" className={s.reply} aria-expanded={answering} onClick={() => setAnswering(!answering)}>{t.answer}</button>}
    </div>
  );
  const cover = <Cover tint={mate.tint} title={t.leftYou(mate.name)} how={t.opensHere} letter={letter} />;
  const unfolded = () => {
    setSince(performance.now() - began.current);
    setOpening(false);
  };
  const cuts = foldsOf(height);
  return (
    <aside
      className={`${notes.slip} ${s.friend} ${hand}`} data-slip={movable ? note.id : ""} data-kind="friend" data-tint={TINTS[note.tint] ?? TINTS[0]} data-at={note.at} data-note={note.id} data-folded={!opened} data-keep-pen data-away={away} inert={away}
      aria-label={opened ? t.noteBy(mate.name) : `${t.leftYou(mate.name)}. ${t.opensHere}.`} lang={t.lang}
      onPointerDown={movable ? takeHold : undefined} onMouseDown={movable ? keepCaret : undefined}
    >
      <div className={notes.hang}>
        <i className={notes.cast} />
        <div
          className={`${notes.sheet} ${s.sheet}`} ref={sheet} data-sheet data-shown={opened && !opening && !turning} inert={!opened} aria-hidden={!opened}
          style={{ "--fold-1": `${cuts[1]}px`, "--fold-2": `${cuts[2]}px` } as CSSProperties}
        >
          <i className={notes.shadow} />
          <div className={s.face} data-up={shown === "own"}>{face("own", since)}</div>
          {said !== null && <div className={s.face} data-up={shown === "mine"}>{face("mine", null)}</div>}
          {movable && <Grip words={movable} />}
        </div>
        {!opened && height > 0 && <div className={s.folded} style={{ height: letter ? height : cuts[1] }}>{cover}</div>}
        {opening && (letter ? <Peel height={height} front={cover} back={face("own", 0)} onDown={unfolded} /> : <Unfold height={height} paper={face("own", 0)} cover={cover} onOpen={unfolded} />)}
        {turning && <Peel height={height} front={face(shown, since === null ? null : 1e5)} back={face(other, null)} onDown={() => { setSide(other); setTurning(false); }} />}
      </div>
      {(answering || answers.length > 0) && (
        <Answers
          answers={answers} writing={answering} name={mate.name} words={t} lang={company.book.language} onTakeBack={company.dropNote} onDone={() => setAnswering(false)}
          onSend={(text) => company.putNote({ id: `a${Date.now().toString(36)}`, at: note.at, line: note.line, text, tint: 0, to: note.id })}
        />
      )}
      <span className="unseen" role="status">{opened && since !== null && `${title}. ${said?.text ?? note.text}`}</span>
    </aside>
  );
}

/** Their words in their own hand. at: how far the writing has come, in milliseconds, or null when it is all there. */
function Written({ text, lang, at }: { text: string; lang: Lang; at: number | null }) {
  if (at === null) return <p className={notes.hand} lang={lang}>{text}</p>;
  return (
    <p className={`${notes.hand} ${s.writing}`} lang={lang} style={{ "--since": `${Math.round(at)}ms` } as CSSProperties}>
      {text.split(/(\s+)/).map((word, i) => <span key={i} style={{ "--after": `${BEFORE_MS + (i / 2) * WORD_MS}ms` } as CSSProperties}>{word}</span>)}
    </p>
  );
}

/** The outside of a folded note. */
export function Cover({ tint, title, how, letter }: { tint: number; title: string; how: string; letter?: boolean }) {
  return <span className={s.cover} data-letter={letter}><Who tint={tint}>{title}</Who><small>{how}</small></span>;
}

interface AnswersProps { answers: PageNote[]; writing: boolean; onSend: (text: string) => void; onDone: () => void; onTakeBack: (id: string) => void; name: string; words: TogetherWords; lang: Lang }

/** One line back, on a strip under the note. */
function Answers({ answers, writing, onSend, onDone, onTakeBack, name, words: t, lang }: AnswersProps) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (writing && window.matchMedia("(hover: hover) and (pointer: fine)").matches) input.current?.focus({ preventScroll: true });
  }, [writing]);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) onSend(text.trim().slice(0, MOST));
    setText("");
    onDone();
  };
  return (
    <div className={s.answers}>
      {answers.map((a) => (
        <div key={a.id} className={s.answer}>
          <p className={notes.hand} lang={langOfText(a.text, lang)}>{a.text}</p>
          <div><small>{t.waits(name)}</small><button type="button" onClick={() => onTakeBack(a.id)}>{t.takeBack}</button></div>
        </div>
      ))}
      {writing && (
        <form className={s.answer} onSubmit={send} onKeyDown={(e) => e.key === "Escape" && onDone()}>
          <input ref={input} className={notes.hand} value={text} maxLength={MOST} aria-label={t.answerHint} placeholder={t.answerHint} onChange={(e) => setText(e.target.value)} />
          <button type="submit" disabled={!text.trim()}>{t.send}</button>
        </form>
      )}
    </div>
  );
}
