"use client";

import { useEffect, useRef, useState } from "react";
import { By } from "@/components/By";
import { OBJECTS, PaperObject } from "@/components/citadel/objects";
import { MAX_WORDS, type Room as Kept } from "@/lib/citadel/types";
import { langOfText } from "@/lib/client/levels";
import type { Lang } from "@/lib/types";
import s from "./palace.module.css";
import { useSaying } from "./useSaying";
import { tell } from "./words";

interface Props { suggested?: string; language: Lang; draft: Kept; onDraft: (next: Kept) => void; onKeep: () => string | null }

const FEW = 7;

/** One object, a few words. The object already stands in the window while the reader decides. */
export function Furnish({ suggested, language, draft, onDraft, onKeep }: Props) {
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  /** The words were said out loud, and nothing in them has been changed since. */
  const [heard, setHeard] = useState(false);
  const change = (next: Partial<Kept>) => { setProblem(null); if ("words" in next) setHeard(false); onDraft({ ...draft, ...next }); };
  const { phase, notice, live, ring, start, stop } = useSaying(language, (said) => {
    change({ words: `${draft.words} ${said}`.trim().slice(0, MAX_WORDS) });
    setHeard(true);
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) field.current?.focus({ preventScroll: true });
  });
  const listening = phase === "listening";
  // The suggested one lies first, and the rest keep their order.
  const [row] = useState(() => OBJECTS.toSorted((a, b) => Number(b.id === suggested || b.id === draft.object) - Number(a.id === suggested || a.id === draft.object)));
  // Few enough to choose from at a glance. The others are one press away.
  const [all, setAll] = useState(false);
  const chosenName = OBJECTS.find((o) => o.id === draft.object)?.name;

  // Someone with a keyboard can write at once. On a phone that would throw a keyboard over the window.
  useEffect(() => { if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) field.current?.focus({ preventScroll: true }); }, []);

  // Fallback for Safari versions without field-sizing: content.
  useEffect(() => {
    const el = field.current;
    if (!el || (typeof CSS !== "undefined" && CSS.supports("field-sizing", "content"))) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft.words]);

  // Lift the fixed footer above the software keyboard on touch screens.
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const el = field.current;
    const vv = window.visualViewport;
    const foot = el?.closest<HTMLElement>("footer");
    if (!el || !vv || !foot) return;
    const update = () => {
      const lift = document.activeElement === el ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
      foot.style.transform = lift > 0 ? `translateY(-${lift}px)` : "";
    };
    const clear = () => { foot.style.transform = ""; };
    el.addEventListener("focus", update);
    el.addEventListener("blur", clear);
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      el.removeEventListener("focus", update);
      el.removeEventListener("blur", clear);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      clear();
    };
  }, []);

  return (
    <form className={s.furnish} onSubmit={(e) => { e.preventDefault(); setProblem(onKeep()); }}>
      <p className={s.told} role="status">{listening ? tell.listening : phase === "hearing" ? tell.hearing : (problem ?? notice ?? (heard ? <By model="saaras" did="Heard" /> : tell.how))}</p>
      <fieldset className={s.things} data-all={all}>
        <legend className="unseen">{tell.things}</legend>
        {(all ? row : row.slice(0, FEW)).map(({ id, name }) => (
          <label key={id} title={name}>
            <input type="radio" name="object" value={id} checked={draft.object === id} onChange={() => change({ object: id })} />
            <PaperObject id={id} /><span className="unseen">{name}</span>
          </label>
        ))}
        {!all && <button type="button" className="link" onClick={() => setAll(true)}>{tell.more}</button>}
      </fieldset>
      {chosenName && <p className={s.told}>{chosenName}</p>}
      <div className={s.line}>
        <textarea
          ref={field} rows={1} maxLength={MAX_WORDS} value={draft.words} readOnly={phase !== "still"} spellCheck={false} lang={langOfText(draft.words, "en-IN").slice(0, 2)}
          aria-label={tell.whyLabel} placeholder={listening ? "" : tell.whyLabel} onChange={(e) => change({ words: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
        />
        <button type="button" className="talk" disabled={phase === "hearing" || !live} data-listening={listening} onClick={listening ? stop : start}>
          <span className="lamp" aria-hidden="true"><i ref={ring} /><b /></span><span>{listening ? tell.sayDone : tell.say}</span>
        </button>
        <button type="submit" className="press" disabled={phase !== "still"}>{tell.keep}</button>
      </div>
    </form>
  );
}
