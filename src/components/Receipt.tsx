"use client";

import { animate } from "motion";
import { useEffect, useRef, useState } from "react";
import { encodeState, toMarkdownNotes } from "@/lib/export/markdown";
import { IN_INK, LEVEL_WORDS, levelOf, nodeById, pageLabel, SOAKED, WASH, weakest } from "@/lib/client/levels";
import { copyText, type Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph, MasteryLevel, SessionState } from "@/lib/types";
import { Ink, wetCorner } from "./ConceptMap";

const BEST_LINES = 3;

export function Receipt({ book, reader, state, session }: { book: BookGraph; reader: Reader; state: ReaderState; session: SessionState }) {
  const [copied, setCopied] = useState<{ what: string; text: string; ok: boolean } | null>(null);
  const copy = async (what: string, text: string) => setCopied({ what, text, ok: await copyText(text) });

  const list = useSettlingInk();
  const inReadingOrder = [...book.nodes].sort((a, b) => (a.pageNumber ?? 0) - (b.pageNumber ?? 0));
  const byLevel = [...book.nodes].sort((a, b) => levelOf(session, b.id) - levelOf(session, a.id) || a.depth - b.depth);
  const best = byLevel.filter((n) => session.beliefs[n.id]?.evidenceSpan && levelOf(session, n.id) >= IN_INK).slice(0, BEST_LINES);
  const disputed = book.nodes.filter((n) => session.beliefs[n.id]?.misconceptionSpan);
  const next = weakest(book, session);
  const inked = book.nodes.filter((n) => levelOf(session, n.id) >= IN_INK).length;
  const lastLine = state.lines[state.lines.length - 1];
  const linking = session.currentAction === "complete" && lastLine?.endsWith("?") ? lastLine : linkingQuestion(book, next[0]?.id);

  return (
    <main className="receipt">
      <header>
        <p className="quiet" lang={book.language}>{[book.title, book.author].filter(Boolean).join(", ")}</p>
        <h1>{inked === 0 ? "The map is still open." : `You put ink on ${inked} of ${book.nodes.length} ideas.`}</h1>
        <div className="receipt-tools">
          <button type="button" className="press" onClick={reader.resume}>Resume</button>
          <button type="button" className="link" onClick={() => void copy("Your notes are", toMarkdownNotes(book, session))}>Copy as Markdown</button>
          <button type="button" className="link" onClick={() => void copy("Your save state is", encodeState(session))}>Copy save state</button>
        </div>
        <div role="status">
          {copied?.ok && <p className="quiet">{copied.what} copied.</p>}
          {copied && !copied.ok && (
            <label className="copy-by-hand">This browser blocked copying. Select the text and copy it yourself.
              <textarea readOnly rows={4} value={copied.text} onFocus={(e) => e.target.select()} />
            </label>
          )}
        </div>
      </header>

      <section aria-labelledby="levels">
        <h2 id="levels">Every idea</h2>
        <ul className="levels" ref={list}>
          {inReadingOrder.map((n) => {
            const level = levelOf(session, n.id);
            return (
              <li key={n.id}>
                <span className="level-paper" data-level={level} data-settle={level}><Ink corner={wetCorner(n.id)} level={level} /></span>
                <span className="level-title" lang={book.language}>{n.title}</span>
                <span className="level-word">{LEVEL_WORDS[level]}</span>
              </li>
            );
          })}
        </ul>
      </section>

      {best.length > 0 && (
        <section aria-labelledby="best">
          <h2 id="best">In your words</h2>
          {best.map((n) => (
            <figure key={n.id}>
              <blockquote>“{typeset(session.beliefs[n.id].evidenceSpan ?? "")}”</blockquote>
              <figcaption lang={book.language}>{n.title}</figcaption>
            </figure>
          ))}
        </section>
      )}

      {disputed.length > 0 && (
        <section aria-labelledby="disputed">
          <h2 id="disputed">Where the page says otherwise</h2>
          {disputed.map((n) => (
            <figure key={n.id} className="disputed">
              <blockquote>“{typeset(session.beliefs[n.id].misconceptionSpan ?? "")}”</blockquote>
              <p lang={book.language}>{typeset(n.verbatimPassage)}</p>
              <figcaption lang={book.language}>{[n.title, pageLabel(n)].filter(Boolean).join(", ")}</figcaption>
            </figure>
          ))}
        </section>
      )}

      {next.length > 0 && (
        <section aria-labelledby="next">
          <h2 id="next">Read these again</h2>
          <ul className="next">
            {next.map((n) => <li key={n.id}><span lang={book.language}>{n.title}</span> <span className="quiet">{pageLabel(n)}</span></li>)}
          </ul>
          {linking && <p className="linking">{typeset(linking)}</p>}
        </section>
      )}
    </main>
  );
}

function linkingQuestion(book: BookGraph, nodeId: string | undefined): string | null {
  const edge = book.edges.find((e) => e.to === nodeId) ?? book.edges.find((e) => e.from === nodeId) ?? book.edges[0];
  const from = nodeById(book, edge?.from ?? null);
  const to = nodeById(book, edge?.to ?? null);
  return from && to ? `How does “${from.title}” lead to “${to.title}”?` : null;
}

/** The ink settles once, idea after idea in reading order, as the light comes up. Any touch or key lands it at once. */
function useSettlingInk() {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const papers = Array.from(list.current?.querySelectorAll<HTMLElement>("[data-settle]") ?? []).filter((el) => el.dataset.settle !== "0");
    const step = Math.min(0.09, 1 / Math.max(1, papers.length));
    const moves = papers.flatMap((paper, i) => {
      const level = Number(paper.dataset.settle) as MasteryLevel;
      const [wash, soak] = [paper.querySelector("[data-wash]"), paper.querySelector("[data-soak]")];
      const settle = { type: "spring", visualDuration: 0.7, bounce: 0, delay: 0.1 + i * step } as const;
      return [
        ...(wash ? [animate(wash, { scale: [0, WASH[level].scale], opacity: [0, WASH[level].opacity] }, settle)] : []),
        ...(soak && level >= SOAKED ? [animate(soak, { opacity: [0, 1] }, settle)] : []),
      ];
    });
    const ending = new AbortController();
    const land = () => {
      ending.abort();
      moves.forEach((move) => move.complete());
    };
    for (const kind of ["pointerdown", "keydown", "wheel"]) window.addEventListener(kind, land, { signal: ending.signal, passive: true });
    return land;
  }, []);
  return list;
}
