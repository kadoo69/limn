import { nodeById } from "@/lib/client/levels";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph } from "@/lib/types";

const percent = (v: number) => `${Math.round(v * 100)}%`;

/** Everything behind the last turn: Prism's numbers, what the pen was refused, and measured times. */
export function ChecksPanel({ book, state }: { book: BookGraph; state: ReaderState }) {
  const { scored, rejected, author, trace, log } = state.checks;
  return (
    <details className="checks">
      <summary>How this was checked</summary>
      {scored.length > 0 && (
        <div className="checks-table">
          <table>
            <caption>Sarvam Prism on your last answer</caption>
            <thead>
              <tr><th scope="col">Idea</th><th scope="col">Explained</th><th scope="col">Mentioned</th><th scope="col">Contradicted</th><th scope="col">Absent</th></tr>
            </thead>
            <tbody>
              {scored.map((s) => (
                <tr key={s.nodeId}>
                  <th scope="row" lang={book.language}>{nodeById(book, s.nodeId)?.title ?? s.nodeId}{s.capped && <small> held back: it repeats the title</small>}</th>
                  <td>{percent(s.explained)}</td><td>{percent(s.mentioned)}</td><td>{percent(s.contradicted)}</td><td>{percent(s.absent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h3>Who wrote the question</h3>
      <p>{author === "planner" ? "Sarvam 105B wrote it, and code checked every line." : "It is a prepared question from the map."}</p>
      {rejected.length > 0 && (
        <>
          <h3>Pen lines refused</h3>
          <ul>{rejected.map((r, i) => <li key={i}><code>{r.line}</code> {r.reason}</li>)}</ul>
        </>
      )}
      {log.length > 0 && (
        <>
          <h3>What the pen did</h3>
          <ul>{log.slice(-10).map((l, i) => <li key={i}><code>{l.line}</code> {l.result}</li>)}</ul>
        </>
      )}
      {trace.length > 0 && (
        <>
          <h3>Calls to Sarvam, as measured</h3>
          <ul>
            {trace.map((t, i) => (
              <li key={i}>{t.product} <code>{t.model}</code> {Math.round(t.ms)} ms{t.inputTokens !== undefined && `, ${t.inputTokens} tokens in`}</li>
            ))}
          </ul>
        </>
      )}
      {trace.length === 0 && <p>No calls yet.</p>}
    </details>
  );
}
