import type { ReactNode } from "react";
import type { ProductTrace } from "@/lib/types";
import s from "./Said.module.css";
import type { Mark, TryState, Verdict } from "./tryout";

export const VERDICTS: Record<Verdict, string> = { clear: "You have it", partly: "Nearly there", named: "Only named", missed: "Not yet", differs: "The page disagrees" };

/** The left page once the book is open again: the reader's own words, and a line for each point. */
export function Said({ state, onLook }: { state: TryState; onLook: (id: string) => void }) {
  const { marks, focus, mode, said } = state;
  const mark = marks.find((m) => m.node.id === focus) ?? null;
  if (mode === "unscored") {
    return (
      <div className={s.said}>
        <p className={s.label}>You said</p>
        <div className={s.words}><q>{said}</q><p>Nothing was marked, because this copy has no Sarvam key. Your words and the page are side by side.</p></div>
      </div>
    );
  }
  return (
    <div className={s.said}>
      <p className={s.label}>{mode === "example" ? "An example answer" : "You said"}</p>
      <div className={s.words}><Finding mark={mark} said={said} /></div>
      <ul className={s.marks}>
        {marks.map((m) => (
          <li key={m.node.id}>
            <button type="button" aria-pressed={m.node.id === focus} data-verdict={m.verdict} onClick={() => onLook(m.node.id)}>
              <span>{m.node.title}</span><span>{VERDICTS[m.verdict]}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Finding({ mark, said }: { mark: Mark | null; said: string }) {
  if (!mark) return <strong>All three, and nothing left out.</strong>;
  const words = <q data-thread-from>{mark.words ?? said}</q>;
  const notes: Record<Verdict, ReactNode> = {
    differs: <>{words}<p data-pen>The page says something else. Read this line again.</p></>,
    partly: <>{words}<p>You have part of it. The page says a little more.</p></>,
    named: <>{words}<p>You named it. Now say how it works.</p></>,
    missed: <><q data-quiet>{said}</q><strong data-thread-from>You left this one out.</strong><p>Read this one line again, not the whole page.</p></>,
    clear: <>{words}<p>The page agrees.</p></>,
  };
  return notes[mark.verdict];
}

/** Which Sarvam product did each step, and how long it took. */
export function Checked({ calls }: { calls: ProductTrace[] }) {
  const last = calls.findLastIndex((c) => c.product === "Sarvam Prism");
  const steps = [
    { job: "Turned your voice into words", calls: calls.filter((c) => c.product === "Saaras") },
    { job: "Followed along while you answered", calls: calls.filter((c, i) => c.product === "Sarvam Prism" && i !== last) },
    { job: "Marked the answer against the page", calls: last < 0 ? [] : [calls[last]] },
  ].filter((step) => step.calls.length > 0);
  return (
    <details className={s.checked}>
      <summary>How this was checked</summary>
      <dl>
        {steps.map(({ job, calls: made }) => (
          <div key={job}><dt>{job}</dt><dd>{made[0].product}, {made.map((c) => Math.round(c.ms)).join(", ")} ms</dd></div>
        ))}
        <div><dt>Decided what counts</dt><dd>Fixed rules in code, no model</dd></div>
      </dl>
    </details>
  );
}
