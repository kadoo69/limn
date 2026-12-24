"use client";

import { useState } from "react";
import { say } from "@/components/citadel/words";
import type { PalaceBook } from "@/lib/citadel/book";
import { MAX_PEOPLE } from "@/lib/citadel/types";
import type { Citadel, CitadelState } from "@/lib/client/citadel";
import { NameForm } from "./NameForm";
import s from "./palace.module.css";
import { Told } from "./Told";
import { linkPath } from "./way";
import { tell } from "./words";

/** Reading one book with friends: making the link, sending it, and leaving again. */
export function Together({ book, store, state: { shared, friends, trouble }, onBack }: { book: PalaceBook; store: Citadel; state: CitadelState; onBack: () => void }) {
  const back = <button type="button" className="link" onClick={onBack}>{say.stepBack}</button>;
  if (book.plan.bookId.startsWith("own-")) return <Told title={tell.mineOnly}><p className={s.how}>{tell.mineOnlyHow}</p><div className={s.ways}>{back}</div></Told>;
  if (!shared) {
    return (
      <Told title={tell.invite}>
        <p className={s.how}>{tell.inviteHow} {tell.shared}</p>
        <NameForm action={tell.make} onName={store.share} />
        <div className={s.ways}>{back}</div>
      </Told>
    );
  }
  if (trouble === "gone") return <Told title={tell.gone}><div className={s.ways}><button type="button" className="press" onClick={() => void store.leave().then(onBack)}>{tell.goneKeep}</button>{back}</div></Told>;
  return <Sharing key={shared.id} store={store} id={shared.id} names={friends.map((f) => f.name)} onBack={onBack} />;
}

function Sharing({ store, id, names, onBack }: { store: Citadel; id: string; names: string[]; onBack: () => void }) {
  const [copied, setCopied] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const link = location.origin + linkPath(id);
  const full = names.length >= MAX_PEOPLE - 1;
  return (
    <Told title={names.length ? tell.together(names) : tell.send}>
      <p className={s.how}>{leaving ? tell.leaveSure : full ? tell.full : `${tell.inviteHow} ${tell.shared}`}</p>
      {!leaving && !full && (
        <div className={s.name}>
          {/* A field, so that the link can still be taken by hand where the browser will not copy it. */}
          <input readOnly value={link} aria-label={tell.link} onFocus={(e) => e.target.select()} />
          <button type="button" className="press" onClick={() => void navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {})}>{copied ? tell.copied : tell.copy}</button>
        </div>
      )}
      {problem && <p className={s.told} role="status">{problem}</p>}
      <div className={s.ways}>
        {leaving
          ? <><button type="button" className="press" onClick={() => void store.leave().then((wrong) => (wrong ? setProblem(wrong) : onBack()))}>{tell.leaveNow}</button><button type="button" className="link" onClick={() => setLeaving(false)}>{tell.stay}</button></>
          : <><button type="button" className="link" onClick={onBack}>{say.stepBack}</button><button type="button" className="link" onClick={() => setLeaving(true)}>{tell.leave}</button></>}
      </div>
    </Told>
  );
}
