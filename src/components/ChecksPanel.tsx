import { JOBS } from "@/lib/client/jobs";
import { nodeById } from "@/lib/client/levels";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph } from "@/lib/types";

const percent = (v: number) => `${Math.round(v * 100)}%`;

/** Which Sarvam product did each step of the last answer and how long it took, then the numbers behind it. */
export function ChecksPanel({ book, state }: { book: BookGraph; state: ReaderState }) {
  const { scored, rejected, author, done, log } = state.checks;
  const t = state.words;
  // Before the first scored answer there is nothing to show for it.
  if (scored.length === 0) return null;
  return (
    <details className="checks">
      <summary>{t.checked}</summary>
      <dl>
        {JOBS.map((job) => {
          const calls = done.filter((d) => d.job === job).map((d) => d.call);
          if (calls.length === 0) return null;
          return <div key={job}><dt>{t.jobs[job]}</dt><dd>{calls[0].product}, {calls.map((c) => Math.round(c.ms)).join(", ")} ms</dd></div>;
        })}
        <div><dt>{t.decided}</dt><dd>{t.byRules}</dd></div>
      </dl>
      <div className="checks-table">
        <table>
          <caption>{t.prismTable}</caption>
          <thead>
            <tr><th scope="col">{t.idea}</th>{t.scores.map((s) => <th key={s} scope="col">{s}</th>)}</tr>
          </thead>
          <tbody>
            {scored.map((s) => (
              <tr key={s.nodeId}>
                <th scope="row" lang={book.language}>{nodeById(book, s.nodeId)?.title ?? s.nodeId}{s.capped && <small lang={t.lang}> {t.heldBack}</small>}</th>
                <td>{percent(s.explained)}</td><td>{percent(s.mentioned)}</td><td>{percent(s.contradicted)}</td><td>{percent(s.absent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>{t.whoWrote}</h3>
      <p>{author === "planner" ? t.planner : t.prepared}</p>
      {rejected.length > 0 && (
        <>
          <h3>{t.refused}</h3>
          <ul>{rejected.map((r, i) => <li key={i}><code>{r.line}</code> {r.reason}</li>)}</ul>
        </>
      )}
      {log.length > 0 && (
        <>
          <h3>{t.penDid}</h3>
          <ul>{log.slice(-10).map((l, i) => <li key={i}><code>{l.line}</code> {l.result}</li>)}</ul>
        </>
      )}
    </details>
  );
}
