"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { guessIn, writerOf } from "@/lib/client/guesses";
import { markBlocks } from "@/lib/client/known";
import { nodeById } from "@/lib/client/levels";
import type { Cell, LaidBlock } from "@/lib/client/pageLayout";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { pullOf } from "@/lib/client/readOn";
import { holds } from "@/lib/client/stickies";
import { asStored, typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { CutEdge } from "./CutEdge";
import { GuessNote } from "./notes/GuessNote";
import { MyNote } from "./notes/MyNote";
import { useMargin } from "./notes/useMargin";
import { PageBlocks } from "./PageBlocks";
import { PassageNote } from "./PassageNote";
import { StillThink } from "./StillThink";
import { KeepOne } from "./palace/KeepOne";
import { usePassing } from "./usePassing";

const MAX_QUOTE = 600;

interface Props { book: BookGraph; reader: Reader; state: ReaderState }

const flat = (text: string) => asStored(text).replace(/\s+/g, " ").trim();

/** The open book: one part at a time, or the whole chapter. */
export function ChapterText({ book, reader, state }: Props) {
  const t = state.words;
  const { parts } = reader;
  const at = parts.findIndex((p) => p.topic.id === state.part);
  const part = at < 0 ? null : parts[at];
  // The whole chapter shares no blocks between parts, so it is laid out from the first block to the last.
  const blocks = useMemo(() => part?.blocks ?? [...new Set(parts.flatMap((p) => p.blocks))], [part, parts]);
  const pages = useMemo(() => {
    const out: { page: number; blocks: LaidBlock[] }[] = [];
    for (const block of blocks) {
      const last = out[out.length - 1];
      if (last?.page === block.page) last.blocks.push(block);
      else out.push({ page: block.page, blocks: [block] });
    }
    return out;
  }, [blocks]);
  const order = useMemo(() => blocks.flatMap((b) => b.rows.flat().flatMap((c) => c.sentences.map((_, i) => `${c.key}/${i}`))), [blocks]);
  // One sentence at a time takes the Tab stop; arrows move between them.
  const [stop, setStop] = useState(order[0] ?? "");

  const quote = state.note?.quote;
  useEffect(() => reader.focusOnChoice(), [reader, quote]);

  const marks = useMemo(() => (state.known ? markBlocks(book, blocks, state.known.marks) : null), [book, blocks, state.known]);
  // The author's own lines that meet something the reader said: from Home, or from what they already know.
  const meetings = useMemo(() => {
    const met = [
      ...(state.belief ? [{ nodeId: state.belief.line.nodeId, said: state.belief.text, against: state.belief.kind === "against", drawn: true }] : []),
      ...(state.known?.marks ?? []).flatMap((m) => (m.mark === "against" && m.nodeId !== state.belief?.line.nodeId ? [{ nodeId: m.nodeId, said: m.said, against: true, drawn: false }] : [])),
    ];
    const out = new Map<string, { said?: string; against: boolean; /** The pen underlines this one when the reader arrives. */ drawn: boolean }>();
    for (const { nodeId, said, against, drawn } of met) {
      const node = nodeById(book, nodeId);
      if (!node) continue;
      const line = flat(node.verbatimPassage);
      let first = true;
      for (const c of blocks.filter((b) => b.page === node.pageNumber).flatMap((b) => b.rows.flat())) {
        for (const [i, s] of c.sentences.entries()) {
          const one = flat(s);
          if (one.length < 2 || !(line.includes(one) || one.includes(line)) || out.has(`${c.key}/${i}`)) continue;
          out.set(`${c.key}/${i}`, { said: first ? said : undefined, against, drawn });
          first = false;
        }
      }
    }
    return out;
  }, [book, blocks, state.belief, state.known]);
  const listening = state.aloud === "reading" || state.aloud === "waiting";

  // Someone who has already said what they think about an idea is not asked to guess at it.
  const guess = useMemo(() => {
    const one = part && guessIn(book, part);
    const spoken = one && (state.belief?.line.nodeId === one.nodeId || state.known?.marks.some((m) => m.nodeId === one.nodeId));
    return spoken ? null : one;
  }, [book, part, state.belief, state.known]);
  const { pad, stickies } = state;
  const written = pad?.fresh ? [...stickies, pad] : stickies;
  // While the book is being read to someone, or dived into, the notes step back.
  const away = state.dive !== null || (state.skip !== null && !state.skip.over) || listening;
  const text = useRef<HTMLDivElement | null>(null);
  usePassing(text, book, blocks);
  const placeText = useCallback((el: HTMLDivElement | null) => {
    text.current = el;
    reader.placeChapter(el);
  }, [reader]);
  useMargin(text, [state.part, state.dive === null, ...written.map((n) => n.id)].join());

  const pick = (cell: string, words: string) => {
    reader.stopAloud();
    reader.stopDive();
    const text = flat(words).slice(0, MAX_QUOTE);
    if (text.length > 1) reader.dispatch({ type: "note", note: { paragraph: cell, quote: text } });
  };
  const sentenceAt = (target: EventTarget) => (target instanceof Element ? target.closest<HTMLElement>("[data-sentence]") : null);
  const cellOf = (el: HTMLElement) => (el.dataset.sentence ?? "").split("/")[0];

  const clicked = (e: MouseEvent) => {
    const sentence = sentenceAt(e.target);
    if (!sentence) return;
    const selection = window.getSelection();
    const dragged = selection && !selection.isCollapsed ? selection.toString() : "";
    if (!dragged) setStop(sentence.dataset.sentence ?? stop);
    // While the book is being read out, a tap moves the voice there.
    if (!dragged && listening) return void reader.readAloud(sentence.dataset.sentence);
    pick(cellOf(sentence), dragged || (sentence.textContent ?? ""));
  };
  const pressed = (e: KeyboardEvent<HTMLElement>) => {
    const sentence = sentenceAt(e.target);
    if (!sentence) return;
    if (e.key === " " && state.aloud) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      return pick(cellOf(sentence), sentence.textContent ?? "");
    }
    const move = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const next = move && order[order.indexOf(sentence.dataset.sentence ?? "") + move];
    if (!next) return;
    e.preventDefault();
    setStop(next);
    e.currentTarget.querySelector<HTMLElement>(`[data-sentence="${next}"]`)?.focus();
  };

  const cell = ({ key, sentences }: Cell) =>
    sentences.map((s, i) => {
      const id = `${key}/${i}`;
      const chosen = state.note?.paragraph === key && (flat(s).includes(state.note.quote) || state.note.quote.includes(flat(s)));
      const met = meetings.get(id);
      return (
        <Fragment key={id}>
          {met?.said && <span className="margin-said" data-against={met.against} lang={t.lang}>{t.youSaidLine(met.said)}</span>}
          <span role="button" className="sentence" data-part data-sentence={id} data-chosen={chosen} data-clash={met?.against && !met.drawn} tabIndex={id === stop ? 0 : -1}>{typeset(s)}</span>
        </Fragment>
      );
    });
  const noteAfter = (block: LaidBlock) => {
    const { note } = state;
    const mine = note && block.rows.flat().find((c) => c.key === note.paragraph);
    return (
      <>
        {written.filter((n) => holds(block, n.at)).map((n) => <MyNote key={n.id} sticky={n} pad={pad?.id === n.id ? pad : null} reader={reader} state={state} away={away} />)}
        {mine && <PassageNote key={note.quote} book={book} reader={reader} state={state} note={note} text={mine.sentences.join("")} />}
      </>
    );
  };

  const guessBefore = (block: LaidBlock) =>
    guess?.block === block.key && <GuessNote key={guess.nodeId} guess={guess} who={writerOf(book)} reader={reader} state={state} away={away} />;

  // On a narrow screen there is no margin, so what the reader said stands above the paragraph.
  const noteBefore = (block: LaidBlock) => {
    if (marks?.get(block.key)?.mark === "known") return <p className="mark-note" data-mark="known" lang={t.lang}>{t.youKnowThis}</p>;
    const met = block.rows.flat().flatMap((c) => c.sentences.flatMap((_, i) => meetings.get(`${c.key}/${i}`) ?? [])).find((m) => m.said);
    return met?.said && <p className="mark-note" data-mark={met.against ? "against" : "with"} lang={t.lang}>{t.youSaidLine(met.said)}</p>;
  };

  const first = blocks[0];
  const next = reader.partAfter();
  const pull = next && pullOf(book, reader.parts, next);
  // A large first letter, only where the part opens on a full paragraph of Latin print.
  const opening = first?.kind === "text" ? first.rows[0][0].sentences.join("") : "";
  const initial = /^[A-Z][a-z ]/.test(opening) && opening.length > 220 && !marks?.has(first.key);
  const stayed = <button type="button" className="link" title={t.sayWhatStayedNote} onClick={() => (part ? reader.ask(part.topic.id, true) : reader.askEverything())}>{t.sayWhatStayed}</button>;
  return (
    <article className="page" data-page data-initial={initial}>
      <div className="page-paper">
      {/* What the pen draws on this page. It lies under the words and goes wherever they go. */}
      <svg className="page-ink" data-ink aria-hidden="true" />
      <div className="chapter-text" lang={book.language} data-focus-root ref={placeText} onClick={clicked} onKeyDown={pressed}>
        {pages.map(({ page, blocks: own }) => (
          <section
            key={page} aria-label={t.pageLong(page)} data-page-number={page}
            ref={(el) => {
              if (!el) return;
              reader.pages.set(page, el);
              return () => void reader.pages.delete(page);
            }}
          >
            {/* Before the page number, so the paragraph under it still opens with its large letter. */}
            {guessBefore(own[0])}
            {(pages.length > 1 || page !== first?.page || part) && <p className="page-number" aria-hidden="true">{page}</p>}
            <PageBlocks blocks={own} cell={cell} before={(b) => <>{b !== own[0] && guessBefore(b)}{noteBefore(b)}</>} after={noteAfter} mark={(b) => marks?.get(b.key)?.mark} />
          </section>
        ))}
      </div>
      </div>
      {/* The page is cut here. The evening of the place stands in the opening, and the next part lies under it. */}
      <footer className="page-end">
        <div className="page-gap" aria-hidden="true"><span><CutEdge down /></span></div>
        <div className="page-last">
        <CutEdge />
        {next ? (
          <>
            {pull && <blockquote className="page-pull" lang={book.language}><p>“{typeset(pull.verbatimPassage)}”</p></blockquote>}
            <p className="page-next" lang={book.language}>{next.topic.title}</p>
            {pull && <p className="page-from">{t.pullFrom(t.page(pull.pageNumber ?? next.blocks[0]?.page ?? 1))}</p>}
            <div className="page-ways">
              <button type="button" className="press" onClick={() => reader.read(next.topic.id)}>{t.readNext}</button>
              {stayed}
              <span className="page-palace">{part && <KeepOne bookId={book.id} nodeIds={part.topic.nodeIds} lang={t.lang === "hi" ? "hi" : "en"} />}</span>
            </div>
          </>
        ) : (
          <>
            <StillThink book={book} reader={reader} state={state} />
            <div className="page-ways">
              <button type="button" className="press" onClick={reader.contents}>{t.contents}</button>
              {stayed}
              <Link className="link" href="/#stories">{t.intoStory}</Link>
              <span className="page-palace">{part && <KeepOne bookId={book.id} nodeIds={part.topic.nodeIds} lang={t.lang === "hi" ? "hi" : "en"} />}</span>
            </div>
          </>
        )}
        <CutEdge down />
        </div>
      </footer>
    </article>
  );
}
