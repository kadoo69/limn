"use client";

import { useState, type FormEvent } from "react";
import { MAX_NAME, MAX_PEOPLE } from "@/lib/citadel/types";
import { copyText } from "@/lib/client/reader";
import { LANG_NAMES, LANGS } from "@/lib/client/levels";
import type { Sticky } from "@/lib/client/stickies";
import { typeset } from "@/lib/client/typeset";
import type { Lang } from "@/lib/types";
import type { Company, CompanyState } from "./company";
import { setMyLanguage, useMyLanguage } from "./myLanguage";
import s from "./together.module.css";
import { notesWaiting, whereIs } from "./where";
import { Who } from "./Who";
import type { TogetherWords } from "./words";

/** The address a friend opens. */
export const invitationTo = (bookId: string, id: string) => `${location.origin}/read/${encodeURIComponent(bookId)}?with=${id}`;

export function LanguageOfNotes({ page, words: t }: { page: Lang; words: TogetherWords }) {
  const mine = useMyLanguage(page);
  return (
    <label className={s.language}>
      <span>{t.notesIn}</span>
      <select value={mine} onChange={(e) => setMyLanguage(e.target.value as Lang)}>{LANGS.map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}</select>
    </label>
  );
}

/** One question and one button. The same wherever somebody is asked for their name. */
export function FirstName({ action, busy: doing, words: t, onName, focus = true }: { action: string; busy: string; words: TogetherWords; onName: (name: string) => Promise<string | null>; /** Only where the question is all there is. On a page the keyboard would jump up. */ focus?: boolean }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem(await onName(name));
    setBusy(false);
  };
  return (
    <form className={s.name} onSubmit={(e) => void go(e)}>
      <input value={name} maxLength={MAX_NAME} autoComplete="given-name" autoCapitalize="words" spellCheck={false} aria-label={t.first} placeholder={t.first} autoFocus={focus && typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches} onChange={(e) => { setName(e.target.value); setProblem(null); }} />
      <button type="submit" className="press" disabled={busy || !name.trim()}>{busy ? doing : action}</button>
      {problem && <p role="status">{problem}</p>}
    </form>
  );
}

type Go = (at: string, byKey: boolean) => void;

/** Where every friend is at the moment the reader asks. It stays as it was then, however they move while it is being read. */
function Where({ company, shared, words: t, onGo }: { company: Company; shared: CompanyState; words: TogetherWords; onGo: Go }) {
  const { book, spots, cells, here } = company;
  const [{ friends, ahead, missed }] = useState(() => ({ friends: shared.mates.map((m) => whereIs(m, spots, cells, here)), ...notesWaiting(shared, spots, here) }));
  return (
    <>
      <ul className={s.where}>
        {friends.map(({ key, name, tint, here: present, spot }) => (
          <li key={key}>
            <Who tint={tint}>{name}</Who>
            <p>{spot ? t.readingAt(spot.page, spot.way) : present ? t.noPage : t.notHere}</p>
            {spot && <p className={s.line} lang={book.language}>{typeset(spot.line)}</p>}
            {spot && <button type="button" className="link" aria-label={t.goThereTo(name)} onClick={(e) => onGo(spot.at, e.detail === 0)}>{t.goThere}</button>}
          </li>
        ))}
      </ul>
      {missed ? (
        <div className={s.more}>
          <p>{t.missed(missed.name, spots.get(missed.at)?.page ?? 1)}</p>
          <button type="button" className="link" onClick={(e) => { company.openNote(missed.id); onGo(missed.at, e.detail === 0); }}>{t.openIt}</button>
        </div>
      ) : ahead && <p>{t.ahead(ahead.count, ahead.name, ahead.page)}</p>}
    </>
  );
}

interface Props { company: Company; shared: CompanyState; words: TogetherWords; stickies: Sticky[]; onDone: () => void; onGo: Go }

/** What stands behind the control in the bar: making the link, sending it, where the friends are, and stopping again. */
export function TogetherSheet({ company, shared, words: t, stickies, onDone, onGo }: Props) {
  const { book } = company;
  const [bring, setBring] = useState(false);
  const [asking, setAsking] = useState(false);
  if (shared.example && !asking) {
    return (
      <div className={s.told}>
        <h2>{t.exampleTitle}</h2>
        <p>{t.exampleHow}</p>
        <Where company={company} shared={shared} words={t} onGo={onGo} />
        <LanguageOfNotes page={book.language} words={t} />
        <div className={s.ways}>
          <button type="button" className="press" onClick={() => setAsking(true)}>{t.invite}</button>
          <button type="button" className="link" onClick={() => { company.leaveExample(); onDone(); }}>{t.exampleEnd}</button>
        </div>
      </div>
    );
  }
  if (shared.phase === "gone") return <div className={s.told}><h2>{t.gone}</h2><div className={s.ways}><button type="button" className="press" onClick={() => void company.leave().then(onDone)}>{t.goneOn}</button></div></div>;
  if (shared.example || shared.phase === "alone" || shared.phase === "joining") {
    const start = async (name: string) => {
      const problem = await company.start(name);
      if (problem === null && bring) stickies.forEach(({ id, at, line, text, tint }) => company.putNote({ id, at, line, text, tint, to: null }));
      return problem;
    };
    return (
      <div className={s.told}>
        <h2>{t.startTitle}</h2>
        <p>{t.startHow}</p>
        {book.sourceType !== "sample" && <p className={s.fine}>{t.ownShare}</p>}
        <FirstName action={t.getLink} busy={t.making} words={t} onName={start} />
        {stickies.length > 0 && <label className={s.bring}><input type="checkbox" checked={bring} onChange={(e) => setBring(e.target.checked)} />{t.bring(stickies.length)}</label>}
        <LanguageOfNotes page={book.language} words={t} />
        <p className={s.fine}>{t.startWhat}</p>
        {company.hasExample && !shared.example && <button type="button" className="link" onClick={() => { company.meetExample(); onDone(); }}>{t.tryIt}</button>}
      </div>
    );
  }
  return <Sending company={company} shared={shared} words={t} onDone={onDone} onGo={onGo} />;
}

function Sending({ company, shared, words: t, onDone, onGo }: Omit<Props, "stickies">) {
  const { book } = company;
  const [copied, setCopied] = useState<"link" | "with" | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const link = invitationTo(shared.bookId ?? book.id, shared.id ?? "");
  const names = shared.mates.map((m) => m.name);
  const left = shared.notes.filter((n) => n.to === null).length;
  const full = names.length >= MAX_PEOPLE - 1;
  const copy = async (what: "link" | "with") => (await copyText(what === "link" ? link : `${t.left(left, book.title)} ${link}`)) && setCopied(what);
  if (leaving) {
    return (
      <div className={s.told}>
        <h2>{t.leave}</h2>
        <p>{problem ?? t.leaveSure}</p>
        <div className={s.ways}>
          <button type="button" className="press" onClick={() => void company.leave().then((wrong) => (wrong ? setProblem(wrong) : onDone()))}>{t.leaveNow}</button>
          <button type="button" className="link" onClick={() => setLeaving(false)}>{t.stay}</button>
        </div>
      </div>
    );
  }
  return (
    <div className={s.told}>
      <h2>{names.length ? t.withTitle(names) : t.sendTitle}</h2>
      {shared.phase === "away" && <p role="status">{t.away}</p>}
      {/* Drawn again only when somebody has joined or left. */}
      {names.length > 0 ? <Where key={shared.mates.map((m) => m.key).join()} company={company} shared={shared} words={t} onGo={onGo} /> : <p>{t.sendHow}</p>}
      {full && <p>{t.full}</p>}
      {/* With somebody here the link is only for one more. */}
      {!full && names.length > 0 && <div className={s.more}><p>{t.roomFor(MAX_PEOPLE - 1 - names.length)}</p><button type="button" className="link" onClick={() => void copy("link")}>{copied === "link" ? t.copied : t.copy}</button></div>}
      {!full && names.length === 0 && (
        <div className={s.name}>
          {/* A field, so that the link can still be taken by hand where the browser will not copy it. */}
          <input readOnly value={link} aria-label={t.link} onFocus={(e) => e.target.select()} />
          <button type="button" className="press" onClick={() => void copy("link")}>{copied === "link" ? t.copied : t.copy}</button>
        </div>
      )}
      {names.length === 0 && left > 0 && <button type="button" className="link" onClick={() => void copy("with")}>{copied === "with" ? t.copied : t.copyWith(left)}</button>}
      <LanguageOfNotes page={book.language} words={t} />
      {names.length === 0 && <p className={s.fine}>{t.startWhat}</p>}
      <button type="button" className="link" onClick={() => setLeaving(true)}>{t.leave}</button>
    </div>
  );
}
