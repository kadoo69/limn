import { langOfText, pageLabel } from "@/lib/client/levels";
import { noteFor, type Point } from "@/lib/client/points";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { Bird } from "./Bird";
import { BookLine } from "./BookLine";
import { By } from "./By";
import { ChecksPanel } from "./ChecksPanel";
import { Branch } from "./Tree";
import s from "./TopicDone.module.css";

interface Props { book: BookGraph; reader: Reader; state: ReaderState; points: Point[]; question: string }

/** After every few questions the reader is offered a place to stop. */
const STOP_EVERY = 3;

/** The quiet page that ends a part: what the reader can now explain, what to look at again, and one way on. */
export function TopicDone({ book, reader, state, points, question }: Props) {
  const t = state.words;
  const unscored = state.last?.outcome === "unscored";
  const held = unscored ? [] : points.filter((p) => p.state === "earned");
  const again = points.filter((p) => !held.includes(p));
  const next = state.bySitting ? reader.upcoming() : null;
  const asked = reader.askedToday();
  return (
    <article className="page done" data-page aria-label={t.recallLabel}>
      {held.length > 0 && (
        <span className={s.bough} aria-hidden="true">
          <Branch at={0}>
            {held.map(({ node }, i) => <span key={node.id} className={s.perch} style={{ left: `${6 + i * 17}%` }}><Bird level={state.session?.beliefs[node.id]?.level ?? 0} /></span>)}
          </Branch>
        </span>
      )}
      <header>
        <p className="done-question" lang={book.language}>{typeset(question)}</p>
        <h1>{unscored ? t.compare : t.gained(held.length)}</h1>
        {unscored && <p className="quiet">{t.compareAll}</p>}
        {!unscored && again.length === 0 && <p className="quiet">{t.wholePart}</p>}
        {!unscored && state.checks.scored.length > 0 && <p className={s.by}><By model="prism" did="Weighed" lang={t.lang} /></p>}
        {unscored && state.last && <Words book={book} text={state.last.transcript} />}
      </header>
      {held.length > 0 && (
        <section aria-label={t.canExplain}>
          <h2>{t.inYourWords}</h2>
          <ul>
            {held.map(({ node, said }) => (
              <li key={node.id} className={s.held}>
                <h3 lang={book.language}>{node.title}</h3>
                {said && <Words book={book} text={said} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      {again.length > 0 && (
        <section>
          <h2>{unscored ? t.bookSays : t.lookAtAgain}</h2>
          <ul>
            {again.map(({ node, state: is, said }) => (
              <li key={node.id} className={s.again} data-disputed={is === "disputed"}>
                <h3 lang={book.language}>{node.title}</h3>
                {is === "disputed" && said && <p className="done-said">{t.youSaidLine(typeset(said))}</p>}
                {!unscored && is !== "disputed" && <p className="done-note">{noteFor(is, t)}</p>}
                <button type="button" className="done-line" onClick={() => reader.openAt(node.id)}>
                  <BookLine book={book} node={node} />
                  <small>{[t.onThePage, pageLabel(node, t)].filter(Boolean).join(", ")}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <footer>
        <button type="button" className="press" onClick={reader.onward}>
          {state.bySitting ? (next ? <>{t.nextPart}<small>{t.minutes(next.minutes)}</small></> : t.toFinish) : t.nextQuestion}
        </button>
        {asked % STOP_EVERY === 0 && asked > 0 && <button type="button" className="link" onClick={reader.finish}>{t.stopNow}</button>}
      </footer>
      <ChecksPanel book={book} state={state} />
    </article>
  );
}

function Words({ book, text }: { book: BookGraph; text: string }) {
  return <p className="said" lang={langOfText(text, book.language)}>“{typeset(text)}”</p>;
}
