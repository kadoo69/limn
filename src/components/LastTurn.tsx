import { langOfText, nodeById, pageLabel } from "@/lib/client/levels";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState, TurnView } from "@/lib/client/readerState";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph, LevelChange } from "@/lib/types";

/** What the last answer changed, always with the reader's own words beside it. */
export function LastTurn({ book, reader, state, turn }: { book: BookGraph; reader: Reader; state: ReaderState; turn: TurnView }) {
  const t = state.words;
  // An idea with no ink cannot lose any, but the reader still needs to see that the page disagrees.
  const unmoved = turn.scored
    .filter((s) => s.contradicted >= 0.72 && !turn.changes.some((c) => c.nodeId === s.nodeId))
    .map((s): LevelChange => ({ nodeId: s.nodeId, from: 0, to: 0, reason: "" }));
  const changes = turn.outcome === "scored" ? [...unmoved, ...turn.changes] : [];
  return (
    <section className="last-turn" aria-label={t.lastAnswer} aria-live="polite" key={state.session?.turn}>
      <p className="said" lang={langOfText(turn.transcript, book.language)}>
        {turn.source === "example" && <span className="tag" lang={t.lang}>{t.exampleAnswer}</span>}“{typeset(turn.transcript)}”
      </p>
      {turn.outcome === "tricked" && <p>{t.tricked}</p>}
      {turn.outcome === "unscored" && (
        <div className="unscored">
          <p>{t.unscored} {state.passageId ? t.compare : t.goOn}</p>
          <button type="button" className="link onward" onClick={reader.onward}>{t.nextQuestion}</button>
        </div>
      )}
      {turn.outcome === "scored" && changes.length === 0 && <p>{t.nothingNew}</p>}
      {changes.length > 0 && (
        <ul>
          {changes.map((change) => <Change key={change.nodeId} book={book} state={state} turn={turn} change={change} />)}
        </ul>
      )}
    </section>
  );
}

function Change({ book, state, turn, change }: { book: BookGraph; state: ReaderState; turn: TurnView; change: LevelChange }) {
  const t = state.words;
  const node = nodeById(book, change.nodeId);
  if (!node) return null;
  const belief = state.session?.beliefs[change.nodeId];
  const up = change.to > change.from;
  const words = turn.scored.find((s) => s.nodeId === change.nodeId)?.evidence ?? (up ? belief?.evidenceSpan : belief?.misconceptionSpan);
  return (
    <li data-up={up}>
      <p className="change-title" lang={book.language}>{node.title}</p>
      <p className="change-level">{up ? t.levels[change.to] : [t.otherwise, pageLabel(node, t)].filter(Boolean).join(", ")}</p>
      {words && words !== turn.transcript && <p className="said" lang={langOfText(words, book.language)}>“{typeset(words)}”</p>}
    </li>
  );
}
