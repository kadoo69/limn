import { useEffect, useRef, useState } from "react";
import { MAX_NAME } from "@/lib/citadel/types";
import s from "./palace.module.css";
import { tell } from "./words";

/** The one thing anybody is asked for: a first name. */
export function NameForm({ action, onName }: { action: string; onName: (name: string) => Promise<string | null> }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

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
    <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setProblem(await onName(name)); setBusy(false); }}>
      <div className={s.name}>
        <input ref={field} value={name} maxLength={MAX_NAME} autoComplete="given-name" autoCapitalize="words" spellCheck={false} aria-label={tell.name} placeholder={tell.name} onChange={(e) => { setName(e.target.value); setProblem(null); }} />
        <button type="submit" className="press" disabled={busy}>{action}</button>
      </div>
      <p className={s.told} role="status">{problem}</p>
    </form>
  );
}
