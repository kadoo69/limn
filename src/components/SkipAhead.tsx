"use client";

import Link from "next/link";
import { useEffect, type CSSProperties } from "react";
import { langOfText, nodeById } from "@/lib/client/levels";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph } from "@/lib/types";
import { CutEdge } from "./CutEdge";
import { CloseIcon } from "./icons";

/** Someone who looks around this long after landing is reading again, so the words step aside. */
const SETTLED_MS = 1_600;

/** The book's answer to "I'm losing interest": what the next stretch says, in a sentence or two, and where to pick it up. */
export function SkipAhead({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  const t = state.words;
  const { skip } = state;
  const on = skip !== null;
  const over = skip?.over ?? false;
  useEffect(() => {
    if (!on) return;
    const pressed = (e: KeyboardEvent) => e.key === "Escape" && reader.stopSkip();
    const since = performance.now();
    const moved = () => over && performance.now() - since > SETTLED_MS && reader.stopSkip();
    const how = { passive: true };
    window.addEventListener("keydown", pressed);
    window.addEventListener("wheel", moved, how);
    window.addEventListener("touchmove", moved, how);
    return () => {
      window.removeEventListener("keydown", pressed);
      window.removeEventListener("wheel", moved);
      window.removeEventListener("touchmove", moved);
    };
  }, [on, over, reader]);

  const land = skip && nodeById(book, skip.land);
  if (!skip || !land) return null;
  const node = skip.over ? null : nodeById(book, skip.missed[skip.at]);
  return (
    <section className="dive skip" data-over={skip.over} aria-label={t.bored} data-keep-pen>
      <CutEdge />
      {node ? (
        <div className="dive-words">
          <p className="quiet skip-lead">{t.boredFair}</p>
          <p className="dive-say" key={node.id} lang={langOfText(node.keyMechanism, book.language)} role="status">
            {node.keyMechanism.split(/(?<= )/).map((word, i) => <span key={i} style={{ "--i": i } as CSSProperties}>{word}</span>)}
          </p>
        </div>
      ) : (
        <div className="dive-words" key="over">
          <p className="dive-say" role="status"><span>{t.boredHere}</span></p>
          <p className="quiet">{t.boredLine(t.page(land.pageNumber ?? 1))}</p>
          <div className="dive-after">
            <button type="button" className="press" onClick={reader.stopSkip}>{t.carryOn}</button>
            <button type="button" className="link" onClick={reader.skipBack}>{t.boredBack}</button>
            <Link className="link skip-other" href="/#shelf">{t.anotherBook}</Link>
          </div>
        </div>
      )}
      {!skip.over && (
        <div className="dive-ways">
          <button type="button" className="link" onClick={reader.skipNow}>{t.boredNow}</button>
          <button type="button" className="round" aria-label={t.close} title={t.close} onClick={reader.stopSkip}><CloseIcon /></button>
        </div>
      )}
    </section>
  );
}
