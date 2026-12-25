import { bylineOf } from "@/lib/client/pageLayout";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { openingLine } from "@/lib/client/story";
import { placeOfSticky } from "@/lib/client/stickies";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { ClosedBook } from "../ClosedBook";
import { CutEdge } from "../CutEdge";
import d from "../Door.module.css";
import { HeldBook } from "../HeldBook";
import { hand } from "../home/hand";
import { Inside } from "../Inside";
import { YourNotes } from "../notes/YourNotes";
import s from "./story.module.css";
import { WhereWeWere, WhoIsWho } from "./Told";
import { useTold } from "./useTold";

/** The doorstep of a story. For somebody new it is how the story begins. For somebody who comes back it is where they were. */
export function StoryContents({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  const t = state.words;
  const { parts } = reader;
  const { recaps, people } = useTold(reader, t);
  const last = state.stopped;
  const next = reader.upcoming();
  const at = last ? parts.find((p) => p.topic.id === placeOfSticky(parts, { at: last.sentence })?.part) ?? null : next;
  const before = recaps.filter(({ part }) => at !== null && parts.indexOf(part) < parts.indexOf(at));
  const begins = openingLine(parts);
  const fresh = !last && next === parts[0];
  const go = last ? reader.carryOn : () => reader.read((next ?? parts[0])?.topic.id ?? null);
  return (
    <div className={`${d.door} ${hand}`}>
      <div className={d.hole} aria-hidden="true" />
      <div className={d.paper} data-doorstep>
        <CutEdge />
        <header className={d.opening}>
          <div>
            <h1 lang={book.language}>{book.title}</h1>
            <p className="byline" lang={book.language}>{bylineOf(book)}</p>
            {fresh && begins && <p className={s.begins} lang={book.language}>{typeset(begins)}</p>}
            <WhereWeWere book={book} words={t} recaps={before} />
            {last && (
              <section className={d.last} aria-label={t.whereYouWere}>
                <p className="quiet">{t.youStopped(t.page(last.page))} <q lang={book.language}>{last.line.length > 110 ? `${last.line.slice(0, last.line.lastIndexOf(" ", 110))} …` : last.line}</q></p>
              </section>
            )}
            <div className={d.ways}>
              <button type="button" className="press" data-tour="read" onClick={go}>{fresh ? t.read : last || next ? t.carryOn : t.againFromTheStart}</button>
              {state.live && before.length > 0 && <button type="button" className="link" onClick={() => reader.hearRecap(before.at(-1)!.recap)}>{t.hearIt}</button>}
            </div>
          </div>
          <div className={d.stands}>
            {book.sourceType === "sample" ? <HeldBook book={book} onOpen={go} /> : <ClosedBook book={book} named />}
          </div>
        </header>
        <Inside book={book} reader={reader} state={state} next={at?.topic.id ?? null} beside={<WhoIsWho book={book} reader={reader} words={t} people={people} />} />
        <YourNotes book={book} reader={reader} state={state} />
        <footer className="opening-end">
          <div><button type="button" className="link" onClick={() => reader.read(null)}>{t.wholeStory}</button></div>
          {book.sourceNote && <details className="fold"><summary>{t.aboutText}</summary><p className="quiet">{book.sourceNote}</p></details>}
        </footer>
        <CutEdge down />
      </div>
      <div className={d.after} aria-hidden="true" />
    </div>
  );
}
