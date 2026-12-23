import s from "./Notes.module.css";
import { Seen } from "./Seen";

const ROWS: { row: string; a: string; b: string; said: boolean }[] = [
  { row: "Type of block", a: "Competitive", b: "Depolarising", said: true },
  { row: "Paralysis", a: "Limp from the start", b: "Twitching, then limp", said: true },
  { row: "Duration", a: "Long", b: "A few minutes", said: true },
  { row: "Histamine release", a: "Marked", b: "Slight", said: false },
  { row: "Neostigmine", a: "Reverses it", b: "Does not reverse it", said: false },
];

/** Notes for an exam are a book too. Drawn by hand, and it says so. */
export function Notes() {
  return (
    <section className={s.notes}>
      <header>
        <h2>Five rows of notes, one question.</h2>
        <p>Use your lecture notes, your textbook or your exam answers. Limn asks, and you say it back.</p>
      </header>
      <Seen className={s.work}>
        <table>
          <caption>An example, drawn from pharmacology notes</caption>
          <thead><tr><td /><th scope="col">Tubocurarine</th><th scope="col">Succinylcholine</th></tr></thead>
          <tbody>{ROWS.map(({ row, a, b }) => <tr key={row}><th scope="row">{row}</th><td>{a}</td><td>{b}</td></tr>)}</tbody>
        </table>
        <div className={s.asked}>
          <h3>How do tubocurarine and succinylcholine differ?</h3>
          <p>“Curare just sits on the receptor, so the muscle goes limp and stays that way. Succinylcholine fires it first. You see twitching, and it wears off in minutes.”</p>
          <ol>
            {ROWS.map(({ row, said }, i) => <li key={row} data-said={said}>{said ? <span>{row}</span> : <span className="unseen">Point {i + 1}, not said yet</span>}</li>)}
          </ol>
          <p>Two are still blank. Read those two rows again, not the whole page.</p>
        </div>
      </Seen>
      <a className="link onward" href="#add">Add your notes</a>
    </section>
  );
}
