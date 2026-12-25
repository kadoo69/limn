"use client";

import { useEffect, useRef, useState } from "react";
import type { Invitation } from "@/lib/citadel/types";
import { lookInside } from "@/lib/client/citadel";
import type { Company } from "./company";
import s from "./together.module.css";
import { FirstName, LanguageOfNotes } from "./TogetherSheet";
import type { TogetherWords } from "./words";

/** Where a friend's link leads: the same book, and one question before it opens. */
export function Invited({ id, company, words: t, onDone }: { id: string; company: Company; words: TogetherWords; onDone: (joined: boolean) => void }) {
  const [found, setFound] = useState<Invitation | string | null>(null);
  const [fine] = useState(() => typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches);
  const card = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let left = false;
    void lookInside(id).then((invitation) => !left && setFound(invitation));
    return () => {
      left = true;
    };
  }, [id]);
  useEffect(() => {
    const dialog = card.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const invitation = typeof found === "string" ? null : found;
  const wrong = typeof found === "string" ? found : invitation && invitation.bookId !== company.book.id ? t.gone : null;
  return (
    <dialog className={s.invited} ref={card} onCancel={(e) => { e.preventDefault(); onDone(false); }} lang={t.lang}>
      <div className={s.told}>
        <h2 role="status">{wrong ?? (invitation ? t.invited(invitation.names, company.book.title) : t.opening)}</h2>
        {invitation && !wrong && (invitation.full ? <p>{t.full}</p> : (
          <>
            <p>{t.startHow}</p>
            <FirstName focus={fine} action={t.comeIn} busy={t.coming} words={t} onName={async (name) => { const problem = await company.join(id, name); if (problem === null) onDone(true); return problem; }} />
            <LanguageOfNotes page={company.book.language} words={t} />
          </>
        ))}
        <button type="button" className="link" onClick={() => onDone(false)}>{t.readAlone}</button>
      </div>
    </dialog>
  );
}
