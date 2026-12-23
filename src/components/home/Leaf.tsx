import type { ReactNode } from "react";
import { OpenHalf } from "../OpenBook";
import s from "./Leaf.module.css";

/** One page of the book, lying open. The other half falls away into light at the gutter. */
export function Leaf({ bookId, folio, lang, children }: { bookId: string; folio: number; lang?: string; children: ReactNode }) {
  return (
    <div className={s.leaf}>
      <div className={s.half}><i /><OpenHalf side="right" bookId={bookId} /></div>
      <div className={s.text} lang={lang}>{children}</div>
      <p className={s.folio}>{folio}</p>
    </div>
  );
}
