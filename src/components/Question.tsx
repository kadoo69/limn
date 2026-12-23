import type { ReactNode } from "react";
import { langOfText } from "@/lib/client/levels";
import type { ReaderState } from "@/lib/client/readerState";
import { typeset } from "@/lib/client/typeset";

const WAITING: Partial<Record<ReaderState["busy"], string>> = {
  hearing: "Writing down what you said",
  weighing: "Reading your answer against the page",
  asking: "Choosing the next question",
};

/** The last question stands alone in large type; anything said before it leads in quietly. */
function splitQuestion(lines: string[]): { lead: string; question: string } {
  const all = lines.join(" ").trim();
  const question = all.match(/[^.!?।]+\?["”’']?$/)?.[0].trim() ?? lines[lines.length - 1] ?? "";
  return { lead: all.slice(0, all.length - question.length).trim(), question };
}

export function Question({ state, children }: { state: ReaderState; children?: ReactNode }) {
  const { lead, question } = splitQuestion(state.lines);
  const waiting = WAITING[state.busy];
  return (
    <div className="question" data-sticks data-waiting={Boolean(waiting)}>
      <div aria-live="polite">
        <div className="question-words" key={question} data-long={question.length > 110}>
          {lead && <p className="question-lead">{typeset(lead)}</p>}
          {question && <h1 lang={langOfText(question, state.lang === "hinglish" ? "hi-IN" : state.lang)}>{typeset(question)}</h1>}
        </div>
      </div>
      <p className="question-status" role="status">{waiting && (state.slow ? `${waiting}. The connection looks slow.` : waiting)}</p>
      {!waiting && children}
    </div>
  );
}
