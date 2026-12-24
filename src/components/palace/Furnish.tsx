"use client";

import { useEffect, useRef, useState } from "react";
import { OBJECTS, PaperObject } from "@/components/citadel/objects";
import { say } from "@/components/citadel/words";
import { MAX_WORDS, type Room as Kept } from "@/lib/citadel/types";
import { langOfText } from "@/lib/client/levels";
import type { Lang } from "@/lib/types";
import s from "./palace.module.css";
import { useSaying } from "./useSaying";
import { tell } from "./words";

interface Props { suggested?: string; language: Lang; draft: Kept; onDraft: (next: Kept) => void; onKeep: () => string | null }

/** One object, a few words. The object already stands in the window while the reader decides. */
export function Furnish({ suggested, language, draft, onDraft, onKeep }: Props) {
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const change = (next: Partial<Kept>) => { setProblem(null); onDraft({ ...draft, ...next }); };
  const { phase, notice, live, ring, start, stop } = useSaying(language, (said) => { change({ words: `${draft.words} ${said}`.trim().slice(0, MAX_WORDS) }); field.current?.focus({ preventScroll: true }); });
  const listening = phase === "listening";
  // The suggested one lies first, and the rest keep their order.
  const [row] = useState(() => OBJECTS.toSorted((a, b) => Number(b.id === suggested) - Number(a.id === suggested)));

  // Someone with a keyboard can write at once. On a phone that would throw a keyboard over the window.
  useEffect(() => { if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) field.current?.focus({ preventScroll: true }); }, []);

  return (
    <form className={s.furnish} onSubmit={(e) => { e.preventDefault(); setProblem(onKeep()); }}>
      <fieldset className={s.things}>
        <legend className="unseen">{tell.things}</legend>
        {row.map(({ id, name }) => (
          <label key={id} title={name}>
            <input type="radio" name="object" value={id} checked={draft.object === id} onChange={() => change({ object: id })} />
            <PaperObject id={id} /><span className="unseen">{name}</span>
          </label>
        ))}
      </fieldset>
      <div className={s.line}>
        <textarea
          ref={field} rows={1} maxLength={MAX_WORDS} value={draft.words} readOnly={phase !== "still"} spellCheck={false} lang={langOfText(draft.words, "en-IN").slice(0, 2)}
          aria-label={tell.whyLabel} placeholder={listening ? "" : tell.why(say.object(draft.object))} onChange={(e) => change({ words: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
        />
        <button type="button" className="talk" disabled={phase === "hearing" || !live} data-listening={listening} onClick={listening ? stop : start}>
          <span className="lamp" aria-hidden="true"><i ref={ring} /><b /></span><span>{listening ? tell.sayDone : tell.say}</span>
        </button>
        <button type="submit" className="press" disabled={phase !== "still"}>{tell.keep}</button>
      </div>
      <p className={s.told} role="status">{listening ? tell.listening : phase === "hearing" ? tell.hearing : (problem ?? notice)}</p>
    </form>
  );
}
