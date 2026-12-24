import { useState } from "react";
import { MAX_NAME } from "@/lib/citadel/types";
import s from "./palace.module.css";
import { tell } from "./words";

/** The one thing anybody is asked for: a first name. */
export function NameForm({ action, onName }: { action: string; onName: (name: string) => Promise<string | null> }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setProblem(await onName(name)); setBusy(false); }}>
      <div className={s.name}>
        <input value={name} maxLength={MAX_NAME} autoComplete="given-name" autoCapitalize="words" spellCheck={false} aria-label={tell.name} placeholder={tell.name} onChange={(e) => { setName(e.target.value); setProblem(null); }} />
        <button type="submit" className="press" disabled={busy}>{action}</button>
      </div>
      <p className={s.told} role="status">{problem}</p>
    </form>
  );
}
