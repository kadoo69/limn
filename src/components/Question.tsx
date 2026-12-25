import type { ReactNode } from "react";
import { By } from "./By";
import { langOfText } from "@/lib/client/levels";
import { GIVEN_BACK, type ReaderState } from "@/lib/client/readerState";
import { typeset } from "@/lib/client/typeset";

const LONG = 95;

/** One question at a time, large and calm. */
export function Question({ state, children }: { state: ReaderState; children?: ReactNode }) {
  const t = state.words;
  const question = state.lines[state.lines.length - 1] ?? "";
  // While the open book shows the reader's words, the question does not print them a second time.
  const lead = state.lines.slice(0, -1).filter((l) => state.said === null || !GIVEN_BACK.test(l)).join(" ");
  const waiting = state.busy === "idle" || state.busy === "listening" ? undefined : t.waiting[state.busy];
  const translated = state.translations.question;
  const lang = langOfText(question, "hi-IN");
  return (
    <div className="question" data-waiting={state.busy === "asking" || state.busy === "weighing"}>
      <div className="question-words" key={question} data-long={question.length > LONG} aria-live="polite">
        {lead && <p className="question-lead" lang={lang}>{typeset(lead)}</p>}
        <h1 lang={lang}>{typeset(question)}</h1>
        {translated?.text && <p className="question-other" lang={translated.lang}>{translated.text}{translated.text !== question && <By model="mayura" did="Translated" lang={t.lang} />}</p>}
      </div>
      <p className="question-status" role="status">{waiting ? (state.slow ? t.slow(waiting) : waiting) : translated && !translated.text ? t.translating : null}</p>
      {children}
    </div>
  );
}
