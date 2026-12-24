import { useState } from "react";
import { say } from "@/lib/client/stage/words";
import type { SceneRole } from "@/lib/types";
import s from "./stage.module.css";

interface Props { roles: SceneRole[]; mine: ReadonlySet<string>; done: string; onDone: (mine: ReadonlySet<string>) => void }

/** One press per part and begin. More than one part can be taken, for two people sharing a screen. */
export function Parts({ roles, mine, done, onDone }: Props) {
  const [picked, setPicked] = useState(mine);
  const flip = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  };
  return (
    <div className={s.parts}>
      <ul>
        {roles.map((role) => (
          <li key={role.id}>
            <button type="button" className={s.part} aria-pressed={picked.has(role.id)} onClick={() => flip(role.id)}>
              <i aria-hidden="true" />
              <span>{say.be(role.name)}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="press" disabled={picked.size === 0} onClick={() => onDone(picked)}>{done}</button>
    </div>
  );
}
