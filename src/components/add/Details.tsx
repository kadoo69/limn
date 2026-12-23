import { desk, type AddState } from "@/lib/client/addChapter";
import { LANG_NAMES, LANGS } from "@/lib/client/levels";
import type { Lang } from "@/lib/types";
import s from "./add.module.css";

const NO_KEY = "This copy of Limn has no Sarvam key, so it cannot read a new chapter. Nothing has been sent.";

interface Props { state: AddState; live: boolean | null; action: string; sends: string; ready?: boolean }

/** The one action and exactly what it sends. The name and the language are already filled in, and can be changed. */
export function Details({ state, live, action, sends, ready = true }: Props) {
  // Until there is something to send there is nothing to press, so there is no dead button.
  if (!ready) return <p className={`${s.small} ${s.before}`}>{live === false ? NO_KEY : sends}</p>;
  return (
    <form
      className={s.details} noValidate
      onSubmit={(e) => {
        e.preventDefault();
        desk.start();
      }}
    >
      <label className={s.field}>
        <span>Title</span>
        <input value={state.title} placeholder={state.source?.kind === "photo" ? "Taken from the first page" : undefined} maxLength={140} autoComplete="off" lang={state.language} onChange={(e) => desk.setTitle(e.target.value)} />
      </label>
      <label className={`${s.field} ${s.language}`}>
        <span>Written in</span>
        <select value={state.language} onChange={(e) => desk.setLanguage(e.target.value as Lang)}>
          {LANGS.map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}
        </select>
      </label>
      <div role="status" className={s.said}>
        {!state.languageKnown && <p>These pages are pictures, so please check the language.</p>}
        {state.problem && <p className={s.problem}>{state.problem}</p>}
      </div>
      <div className={s.go}>
        {live !== false && <button type="submit" className={`press ${s.press}`}>{action}</button>}
        <p className={s.small}>{live === false ? NO_KEY : sends}</p>
      </div>
    </form>
  );
}
