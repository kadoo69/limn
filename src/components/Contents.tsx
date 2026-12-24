import { topicProgress } from "@/lib/graph/topics";
import { nodesOf } from "@/lib/client/readOn";
import { EXPLAINED, isDisputed, langOfText, levelOf, nodeById, standing } from "@/lib/client/levels";
import { bylineOf } from "@/lib/client/pageLayout";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph, SessionState, Topic } from "@/lib/types";
import { ClosedBook } from "./ClosedBook";
import { HeldBook } from "./HeldBook";
import { partOfNode } from "@/lib/client/sittings";
import { tryKnown } from "@/lib/client/tryKnown";
import { KnowThis } from "./KnowThis";
import { Leaves } from "./Leaves";
import { PasteState } from "./PasteState";

interface Props { book: BookGraph; reader: Reader; state: ReaderState }

/** The chapter at a glance: the book, one obvious next thing, its pages, and its parts by name. */
export function Contents({ book, reader, state }: Props) {
  const t = state.words;
  const session = state.saved ?? state.session;
  const back = Boolean(session && session.turn > 0);
  const known = book.nodes.filter((n) => levelOf(session, n.id) >= EXPLAINED && !isDisputed(session, n.id)).length;
  const next = reader.upcoming();
  const due = state.due.length > 0;
  const old = back && !due ? reader.fromLastTime() : null;
  const last = state.stopped;
  const before = nodesOf(book, last?.before ?? []);
  return (
    <>
      <header className="opening">
        {book.sourceType === "sample" ? <HeldBook book={book} onOpen={last && !due ? reader.carryOn : next ? () => reader.read(next.topic.id) : undefined} /> : <ClosedBook book={book} named />}
        <div>
          <h1 lang={book.language}>{book.title}</h1>
          <p className="byline" lang={book.language}>{bylineOf(book)}</p>
          {back && known > 0 && !due && <p>{t.canNow(known)}</p>}
          {due && <p>{t.askedAgain} <strong lang={book.language}>{state.due.flatMap((id) => nodeById(book, id)?.title ?? []).join(", ")}</strong></p>}
          {last && !due && (
            <section className="last-time" aria-label={t.whereYouWere}>
              <p className="quiet">{t.whereYouWere}</p>
              {before.length > 0 && <p lang={langOfText(before[0].keyMechanism, book.language)}>{before.map((n) => n.keyMechanism).join(" ")}</p>}
              <p className="quiet">{t.youStopped(t.page(last.page))} <q lang={book.language}>{last.line.length > 110 ? `${last.line.slice(0, last.line.lastIndexOf(" ", 110))} …` : last.line}</q></p>
            </section>
          )}
          <div className="opening-ways">
            {due && <button type="button" className="press" onClick={() => reader.review(state.due)}>{t.askNow}</button>}
            {last && !due && <button type="button" className="press" onClick={reader.carryOn}>{t.carryOn}</button>}
            {last && !due && state.live && before.length > 0 && <button type="button" className="link" onClick={reader.hearLastTime}>{t.hearIt}</button>}
            {next && (due || !last) && (
              <button type="button" className={due ? "link" : "press"} onClick={() => reader.read(next.topic.id)}>
                {back || state.place ? t.carryOn : t.readFirst}<small>{t.minutes(next.minutes)}</small>
              </button>
            )}
            {next && !due && !last && <button type="button" className="link" onClick={() => reader.diveInto(next.topic.id)}>{t.dive}</button>}
          </div>
        </div>
      </header>
      <Leaves book={book} reader={reader} state={state} />
      <KnowThis reader={reader} state={state} example={tryKnown(book.id)} />
      <Parts book={book} reader={reader} state={state} next={next?.topic.id ?? null} />
      <footer className="opening-end">
        <div>
          <button type="button" className="link" onClick={() => reader.read(null)}>{t.wholeChapter}</button>
          <button type="button" className="link" onClick={reader.askEverything}>{t.askAll}</button>
          {old && <button type="button" className="link" onClick={() => reader.review([old])}>{t.lastTime}</button>}
          {back && <button type="button" className="link" onClick={reader.startOver}>{t.startOver}</button>}
        </div>
        <details className="fold">
          <summary>{t.aboutText}</summary>
          {book.sourceNote && <p className="quiet">{book.sourceNote}</p>}
          <p className="quiet">{t.mapBy(book.mapAuthor)}</p>
        </details>
        <PasteState reader={reader} state={state} />
      </footer>
    </>
  );
}

/** The parts by name, each with how long it takes and, once the reader has said what they know, how much of it is new. */
function Parts({ book, reader, state, next }: Props & { next: string | null }) {
  const t = state.words;
  const many = reader.parts.length > MANY;
  return (
    <section className="parts" aria-label={t.parts}>
      <ol className="topics" data-many={many}>
        {reader.parts.map((part) => {
          const { topic, minutes } = part;
          const marks = state.known?.marks.filter((m) => partOfNode(book, reader.parts, m.nodeId) === part) ?? [];
          const fresh = marks.filter((m) => m.mark === "new").length;
          const against = marks.filter((m) => m.mark === "against").length;
          const says = marks.length === 0 ? null : against > 0 ? t.againstCount(against) : fresh > 0 ? t.newCount(fresh) : t.youKnowThis;
          return (
            <li key={topic.id} data-next={topic.id === next}>
              <button type="button" className="topic-open" aria-label={t.readPart(topic.title)} onClick={() => reader.read(topic.id)}>
                <span lang={book.language}>{topic.title}</span>
                <small>{[topic.id === next && state.place !== null && t.nextUp, t.page(part.blocks[0]?.page ?? topic.page), t.minutes(minutes)].filter(Boolean).join(", ")}</small>
              </button>
              {says && <p className="part-says" data-mark={against > 0 ? "against" : fresh > 0 ? "new" : "known"}>{says}</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** From here the list is set tighter. */
const MANY = 14;

interface ListProps extends Props { session: SessionState | null; next?: string | null }

export function TopicList({ book, reader, state, session, next = null }: ListProps) {
  const t = state.words;
  const many = reader.parts.length > MANY;
  // When every part takes as long as the last, saying so on each line is only noise.
  const timed = !many && new Set(reader.parts.map((p) => p.minutes)).size > 1;
  return (
    <ol className="topics" data-many={many}>
      {reader.parts.map(({ topic, minutes }) => {
        const name = topic.fromBook ? topic.title : topic.question;
        const { covered, total } = session ? topicProgress(book, session, topic.id) : { covered: 0, total: topic.nodeIds.length };
        return (
          <li key={topic.id} data-next={topic.id === next}>
            <button type="button" className="topic-open" aria-label={t.readPart(name)} onClick={() => reader.read(topic.id)}>
              <span lang={book.language}>{name}</span>
              <small>{[topic.id === next && t.nextUp, t.page(topic.page), timed && t.minutes(minutes)].filter(Boolean).join(", ")}</small>
            </button>
            <Marks book={book} topic={topic} session={session} state={state} label={t.pointsKnown(covered, total)} />
            <button type="button" className="link topic-ask" aria-label={`${t.askThis}: ${name}`} onClick={() => reader.ask(topic.id, false)}>{t.askThis}</button>
          </li>
        );
      })}
    </ol>
  );
}

/** One small mark for each point, in the colour of how well it is known. */
function Marks({ book, topic, session, state, label }: { book: BookGraph; topic: Topic; session: SessionState | null; state: ReaderState; label: string }) {
  return (
    <span className="marks" role="img" aria-label={label}>
      {topic.nodeIds.map((id) => {
        const node = nodeById(book, id);
        const level = levelOf(session, id);
        // Only a point the reader has met is named, so the marks never give an answer away.
        const met = level > 0 || isDisputed(session, id);
        return <i key={id} data-level={level} data-disputed={isDisputed(session, id)} title={node && met ? `${node.title}: ${standing(session, node, state.words)}` : undefined} />;
      })}
    </span>
  );
}
