import { topicProgress } from "@/lib/graph/topics";
import { EXPLAINED, isDisputed, levelOf, nodeById, standing } from "@/lib/client/levels";
import { bylineOf } from "@/lib/client/pageLayout";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph, SessionState, Topic } from "@/lib/types";
import { ClosedBook } from "./ClosedBook";
import { PasteState } from "./PasteState";

interface Props { book: BookGraph; reader: Reader; state: ReaderState }

/** The chapter at a glance: the book, one obvious next thing, and its questions in the order they come. */
export function Contents({ book, reader, state }: Props) {
  const t = state.words;
  const session = state.saved ?? state.session;
  const back = Boolean(session && session.turn > 0);
  const known = book.nodes.filter((n) => levelOf(session, n.id) >= EXPLAINED && !isDisputed(session, n.id)).length;
  const next = reader.upcoming();
  const due = state.due.length > 0;
  const old = back && !due ? reader.fromLastTime() : null;
  return (
    <>
      <header className="opening">
        <ClosedBook book={book} named />
        <div>
          <h1 lang={book.language}>{book.title}</h1>
          <p className="byline" lang={book.language}>{bylineOf(book)}</p>
          {back && known > 0 && !due && <p>{t.canNow(known)}</p>}
          {due && <p>{t.askedAgain} <strong lang={book.language}>{state.due.flatMap((id) => nodeById(book, id)?.title ?? []).join(", ")}</strong></p>}
          <div className="opening-ways">
            {due && <button type="button" className="press" onClick={() => reader.review(state.due)}>{t.askNow}</button>}
            {next && (
              <button type="button" className={due ? "link" : "press"} onClick={() => reader.read(next.topic.id)}>
                {back || state.place ? t.carryOn : t.readFirst}<small>{t.minutes(next.minutes)}</small>
              </button>
            )}
            {old && <button type="button" className="link" onClick={() => reader.review([old])}>{t.lastTime}</button>}
            {!old && !due && <button type="button" className={next ? "link" : "press"} onClick={reader.askEverything}>{t.askAll}</button>}
          </div>
        </div>
      </header>
      <TopicList book={book} reader={reader} state={state} session={session} next={next?.topic.id ?? null} />
      <footer className="opening-end">
        <div>
          <button type="button" className="link" onClick={() => reader.read(null)}>{t.wholeChapter}</button>
          {(old || due) && <button type="button" className="link" onClick={reader.askEverything}>{t.askAll}</button>}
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
