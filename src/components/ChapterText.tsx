"use client";

import { Fragment, startTransition, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { guessIn, writerOf } from "@/lib/client/guesses";
import { markBlocks } from "@/lib/client/known";
import { nodeById } from "@/lib/client/levels";
import type { Cell, LaidBlock } from "@/lib/client/pageLayout";
import { placeWords, type HardWord } from "@/lib/client/hardWords";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { holds } from "@/lib/client/stickies";
import { asStored } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { sentenceAt, swipe, type Drawn } from "@/lib/client/ahead";
import { MAX_QUOTE as MOST_MARKED } from "@/lib/together/types";
import type { Company, CompanyState } from "./together/company";
import { exampleIdea } from "./together/exampleFriend";
import { FriendNote } from "./together/FriendNote";
import { pickedIn, useStrokes } from "./together/highlights";
import { Markers } from "./together/Markers";
import { Offer, offerIsAway, putOfferAway } from "./together/Offer";
import { useMyLanguage } from "./together/myLanguage";
import { Painted } from "./together/Painted";
import { PassageBar } from "./together/PassageBar";
import { useReached, useWhere } from "./together/useReached";
import { togetherWords } from "./together/words";
import { Writing } from "./together/Writing";
import { GuessNote } from "./notes/GuessNote";
import { MyNote } from "./notes/MyNote";
import { useMargin } from "./notes/useMargin";
import { PageBlocks } from "./PageBlocks";
import { PassageNote } from "./PassageNote";
import { Meaning } from "./Meaning";
import { PartEnd } from "./PartEnd";
import { setsOff } from "@/lib/client/bookFlight";
import { lineEnds } from "@/lib/client/lineEnds";
import { PageWays } from "./ReadingBar";
import { usePassing } from "./usePassing";
import { usePointing } from "./usePointing";

const MAX_QUOTE = 600;

interface Props { book: BookGraph; reader: Reader; state: ReaderState; company: Company; shared: CompanyState; hard: HardWord[]; onInvite: () => void }

/** The words the reader has just chosen: what a highlight would cover, and where they are on the paper. */
interface Picked { quote: string; marks: ReturnType<typeof swipe>; x: number; y: number; asked: boolean; /** Chosen without a pointer, so a hard word in them cannot be pressed and is explained at once. */ told: boolean }

const flat = (text: string) => asStored(text).replace(/\s+/g, " ").trim();

/** The open book: one part at a time, or the whole chapter. */
export function ChapterText({ book, reader, state, company, shared, hard, onInvite }: Props) {
  const t = state.words;
  const tt = togetherWords(t.lang);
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

  // Out of a shut book the paper and its words come first. What is laid on them follows while the cover is still on its way.
  const [whole, setWhole] = useState(() => typeof document === "undefined" || !setsOff());
  useEffect(() => {
    if (whole) return;
    const next = requestAnimationFrame(() => startTransition(() => setWhole(true)));
    return () => cancelAnimationFrame(next);
  }, [whole]);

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
  usePointing(text);

  // ---- Reading together
  const under = useRef<HTMLDivElement>(null);
  const mine = useMemo(() => shared.highlights.map((h): Drawn => ({ ...h, tint: shared.me?.tint ?? 0, name: null })), [shared.highlights, shared.me]);
  const theirs = useMemo(() => shared.mates.flatMap((m) => m.highlights.map((h): Drawn => ({ ...h, tint: m.tint, name: m.name }))), [shared.mates]);
  const lying = useMemo(() => {
    const out = new Map<string, Drawn[]>();
    for (const h of [...mine, ...theirs.filter((one) => shared.reached.includes(one.id))]) out.set(h.cell, [...(out.get(h.cell) ?? []), h]);
    return out;
  }, [mine, theirs, shared.reached]);
  useStrokes(text, under, [...lying.values()].flat().map((h) => h.id));
  const inPart = useMemo(() => new Set(order), [order]);
  const left = useMemo(
    () => shared.mates.flatMap((mate) => mate.notes.filter((n) => inPart.has(n.at)).map((note) => ({ note, mate })))
      .sort((a, b) => order.indexOf(a.note.at) - order.indexOf(b.note.at) || Number(a.note.to !== null) - Number(b.note.to !== null)),
    [shared.mates, inPart, order],
  );
  const waiting = [
    ...theirs.filter((h) => !shared.reached.includes(h.id)).map((h) => ({ id: h.id, at: `${h.cell}/${sentenceAt(company.cells.get(h.cell) ?? [], h.start)}`, atOnce: true })),
    ...left.filter(({ note }) => !shared.opened.includes(note.id)).map(({ note }) => ({ id: note.id, at: note.at })),
  ];
  useReached(text, waiting, (id) => (theirs.some((h) => h.id === id) ? company.reach(id) : company.openNote(id)), !away);
  // What a friend marks on the lines that can be seen now is drawn while they make it.
  const { drawn, reached } = shared;
  useEffect(() => {
    for (const h of theirs) {
      if (!drawn.includes(h.id) || reached.includes(h.id)) continue;
      const line = text.current?.querySelector(`[data-sentence="${h.cell}/${sentenceAt(company.cells.get(h.cell) ?? [], h.start)}"]`)?.getClientRects()[0];
      if (line && line.top < window.innerHeight) company.reach(h.id);
    }
  }, [company, theirs, drawn, reached]);
  const writing = pad?.at ?? null;
  const whereAt = useRef<string | null>(null);
  useWhere(text, state.part ?? "", (sentence) => {
    whereAt.current = sentence;
    company.at({ part: state.part, at: sentence, writing });
  });
  // Until a line has come to the middle of the window, the reader is at the first one.
  const opens = order[0] ?? null;
  useEffect(() => {
    if (!whereAt.current || !inPart.has(whereAt.current)) whereAt.current = opens;
    company.at({ part: state.part, at: whereAt.current, writing });
  }, [company, state.part, writing, opens, inPart]);
  // Asked once, beside the line the example begins at.
  const [offered, setOffered] = useState(() => typeof window !== "undefined" && !offerIsAway());
  const idea = nodeById(book, exampleIdea(book.id));
  const offerAt = whole && offered && shared.phase === "alone" && idea ? [...lineEnds(book, blocks)].find(([, ids]) => ids.includes(idea.id))?.[0] : undefined;
  const answerOffer = (then?: () => void) => {
    putOfferAway();
    setOffered(false);
    then?.();
  };
  const placeText = useCallback((el: HTMLDivElement | null) => {
    text.current = el;
    reader.placeChapter(el);
  }, [reader]);
  useMargin(text, [state.part, state.dive === null, ...written.map((n) => n.id), ...left.map(({ note }) => note.id), offerAt, ...shared.mates.map((m) => m.place?.writing)].join(), whole);

  const [picked, setPicked] = useState<Picked | null>(null);
  /** Chooses the words of a range. at: where the hand is, or null for the keyboard. */
  const pick = (range: Range, at: { x: number; y: number } | null) => {
    const root = text.current;
    const marks = swipe(company.cells, root ? pickedIn(root, range) : [], MOST_MARKED);
    const paper = root?.closest(".page-paper")?.getBoundingClientRect();
    if (marks.length === 0 || !paper) return;
    reader.stopAloud();
    reader.stopDive();
    // The printed line under the hand.
    const off = (r: DOMRect) => (at ? Math.abs(r.top + r.height / 2 - at.y) : 0);
    const line = [...range.getClientRects()].filter((r) => r.width > 1).sort((a, b) => off(a) - off(b))[0];
    const quote = flat(marks[0].quote).slice(0, MAX_QUOTE);
    setPicked({ quote, marks, x: (at?.x ?? (line?.left ?? 0) + (line?.width ?? 0) / 2) - paper.left, y: (line?.top ?? at?.y ?? 0) - paper.top, asked: false, told: at === null });
    reader.dispatch({ type: "note", note: { paragraph: marks[0].cell, quote } });
  };
  const letGo = useCallback(() => reader.dispatch({ type: "note", note: null }), [reader]);
  const sentenceOf = (target: EventTarget) => (target instanceof Element ? target.closest<HTMLElement>("[data-sentence]") : null);
  const across = (first: Node, last: Node) => {
    const range = document.createRange();
    range.setStartBefore(first);
    range.setEndAfter(last);
    return range;
  };
  /** The words of one highlight, wherever its pieces are. */
  const strokeAt = (target: EventTarget): Range | null => {
    const id = target instanceof Element ? target.closest<HTMLElement>("[data-highlights]")?.dataset.highlights?.split(" ")[0] : undefined;
    const pieces = id ? [...(text.current?.querySelectorAll(`[data-highlights~="${id}"]`) ?? [])] : [];
    return pieces.length > 0 ? across(pieces[0], pieces[pieces.length - 1]) : null;
  };

  // ---- Hard words
  const hardIn = useMemo(() => placeWords(company.parts, whole ? hard : []), [company, hard, whole]);
  const inHindi = useMyLanguage(book.language) === "hi-IN";
  const [meant, setMeant] = useState<{ word: HardWord; x: number; y: number } | null>(null);
  const forget = useCallback(() => setMeant(null), []);
  const explain = (el: HTMLElement, x: number) => {
    const word = hard.find((w) => w.term === el.dataset.word);
    const paper = el.closest(".page-paper")?.getBoundingClientRect();
    const boxes = [...el.getClientRects()];
    // A phrase can run over the end of a line, so the slip hangs from the piece that was pressed.
    const box = boxes.find((b) => x >= b.left && x <= b.right) ?? boxes[0];
    if (!word || !paper || !box) return;
    letGo();
    setMeant({ word, x: box.left - paper.left, y: box.bottom - paper.top });
  };

  const clicked = (e: MouseEvent) => {
    const selection = window.getSelection();
    const at = { x: e.clientX, y: e.clientY };
    if (selection && !selection.isCollapsed && selection.toString().trim()) return pick(selection.getRangeAt(0).cloneRange(), at);
    const sentence = sentenceOf(e.target);
    if (!sentence) return;
    setStop(sentence.dataset.sentence ?? stop);
    // While the book is being read out, a tap moves the voice there.
    if (listening) return void reader.readAloud(sentence.dataset.sentence);
    const word = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-word]") : null;
    if (word) return explain(word, e.clientX);
    pick(strokeAt(e.target) ?? across(sentence, sentence), at);
  };
  const pressed = (e: KeyboardEvent<HTMLElement>) => {
    const sentence = sentenceOf(e.target);
    if (!sentence) return;
    if (e.key === " " && state.aloud) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      return pick(across(sentence, sentence), null);
    }
    const move = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const next = move && order[order.indexOf(sentence.dataset.sentence ?? "") + move];
    if (!next) return;
    e.preventDefault();
    setStop(next);
    e.currentTarget.querySelector<HTMLElement>(`[data-sentence="${next}"]`)?.focus();
  };
  // A finger makes a selection without a click, so the page waits until it rests.
  const latest = useRef(pick);
  useEffect(() => {
    latest.current = pick;
  });
  useEffect(() => {
    if (window.matchMedia("(hover: hover)").matches) return;
    let timer = 0;
    const changed = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || !selection.toString().trim() || !text.current?.contains(selection.anchorNode)) return;
        latest.current(selection.getRangeAt(0).cloneRange(), null);
      }, 500);
    };
    document.addEventListener("selectionchange", changed);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", changed);
    };
  }, []);

  const chosen = picked && state.note?.quote === picked.quote ? picked : null;
  const meet = (list: Drawn[]) => (chosen ? list.filter((h) => chosen.marks.some((m) => m.cell === h.cell && m.start < h.end && m.end > h.start)) : []);
  const own = meet(mine);
  const [friendly] = meet(theirs.filter((h) => shared.reached.includes(h.id)));
  const marked = chosen !== null && chosen.marks.every((m) => own.some((h) => h.cell === m.cell && h.start <= m.start && h.end >= m.end));
  /** Draws a highlight, or takes it off. Swiping over the end of one makes it longer. */
  const markIt = () => {
    if (!chosen) return;
    company.unhighlight(own.map((h) => h.id));
    if (!marked) {
      company.highlight(chosen.marks.map((m) => {
        const joined = own.filter((h) => h.cell === m.cell);
        const [start, end] = [Math.min(m.start, ...joined.map((h) => h.start)), Math.max(m.end, ...joined.map((h) => h.end))];
        return { cell: m.cell, start, end, quote: (company.cells.get(m.cell) ?? []).join("").slice(start, end) };
      }));
    }
    window.getSelection()?.removeAllRanges();
    letGo();
  };

  const cell = ({ key, sentences }: Cell) =>
    sentences.map((s, i) => {
      const id = `${key}/${i}`;
      const from = sentences.slice(0, i).join("").length;
      const isChosen = chosen && !chosen.asked
        ? chosen.marks.some((m) => m.cell === key && m.start <= from && m.end >= from + s.trimEnd().length)
        : state.note?.paragraph === key && (flat(s).includes(state.note.quote) || state.note.quote.includes(flat(s)));
      const met = meetings.get(id);
      return (
        <Fragment key={id}>
          {met?.said && <span className="margin-said" data-against={met.against} lang={t.lang}>{t.youSaidLine(met.said)}</span>}
          <span role="button" className="sentence" data-part data-sentence={id} data-chosen={isChosen} data-clash={met?.against && !met.drawn} tabIndex={id === stop ? 0 : -1}><Painted sentence={s} from={from} marks={lying.get(key)} hard={hardIn.get(key)} words={tt} /></span>
        </Fragment>
      );
    });
  const noteAfter = (block: LaidBlock) => {
    if (!whole) return null;
    const { note } = state;
    const open = note && block.rows.flat().find((c) => c.key === note.paragraph);
    return (
      <>
        {shared.mates.filter((m) => m.place?.writing && holds(block, m.place.writing)).map((m) => <Writing key={m.key} mate={m} at={m.place?.writing ?? ""} words={tt} away={away} />)}
        {written.filter((n) => holds(block, n.at)).map((n) => <MyNote key={n.id} sticky={n} pad={pad?.id === n.id ? pad : null} reader={reader} state={state} away={away} seen={shared.notes.some((one) => one.id === n.id) ? tt.seen : null} />)}
        {left.filter(({ note: n }) => holds(block, n.at)).map(({ note: n, mate }) => <FriendNote key={n.id} note={n} mate={mate} company={company} shared={shared} words={tt} away={away} />)}
        {open && chosen?.asked && <PassageNote key={note.quote} book={book} reader={reader} state={state} note={note} text={open.sentences.join("")} />}
      </>
    );
  };

  const guessBefore = (block: LaidBlock) =>
    whole && guess?.block === block.key && <GuessNote key={guess.nodeId} guess={guess} who={writerOf(book)} reader={reader} state={state} away={away} />;

  // On a narrow screen there is no margin, so what the reader said stands above the paragraph.
  const noteBefore = (block: LaidBlock) => {
    if (marks?.get(block.key)?.mark === "known") return <p className="mark-note" data-mark="known" lang={t.lang}>{t.youKnowThis}</p>;
    const met = block.rows.flat().flatMap((c) => c.sentences.flatMap((_, i) => meetings.get(`${c.key}/${i}`) ?? [])).find((m) => m.said);
    return met?.said && <p className="mark-note" data-mark={met.against ? "against" : "with"} lang={t.lang}>{t.youSaidLine(met.said)}</p>;
  };

  // Before its paragraph, so that on a narrow screen it is seen with the line and not after it.
  const offer = (block: LaidBlock) => whole && offerAt && holds(block, offerAt) && (
    <Offer at={offerAt} words={tt} away={away} onExample={() => answerOffer(company.meetExample)} onInvite={() => answerOffer(onInvite)} onAway={() => answerOffer()} />
  );

  const first = blocks[0];
  // A large first letter, only where the part opens on a full paragraph of Latin print.
  const opening = first?.kind === "text" ? first.rows[0][0].sentences.join("") : "";
  const initial = /^[A-Z][a-z ]/.test(opening) && opening.length > 220 && !marks?.has(first.key);
  return (
    <article className="page" data-page data-initial={initial}>
      <div className="page-paper">
      {/* What the pen draws on this page. It lies under the words and goes wherever they go. */}
      <svg className="page-ink" data-ink aria-hidden="true" />
      <div className="page-strokes" ref={under} aria-hidden="true" />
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
            {page !== first?.page && <PageWays reader={reader} state={state} />}
            <PageBlocks blocks={own} cell={cell} before={(b) => <>{b !== own[0] && guessBefore(b)}{noteBefore(b)}{offer(b)}</>} after={noteAfter} mark={(b) => marks?.get(b.key)?.mark} />
          </section>
        ))}
      </div>
      {shared.mates.length > 0 && <Markers text={text} mates={shared.mates.filter((m) => inPart.has(m.place?.writing ?? m.place?.at ?? ""))} page={(s) => t.page(company.spots.get(s)?.page ?? 1)} words={tt} />}
      {meant && <Meaning x={meant.x} y={meant.y} term={meant.word.term} says={inHindi ? meant.word.hi : meant.word.en} termLang={book.language} lang={inHindi ? "hi" : "en"} onShut={forget} />}
      {chosen && !chosen.asked && (
        <PassageBar
          spot={chosen} meanings={chosen.told ? chosen.marks.flatMap((m) => (hardIn.get(m.cell) ?? []).filter((h) => h.start < m.end && h.end > m.start)).map(({ word }) => ({ term: word.term, says: inHindi ? word.hi : word.en })) : []} words={tt} marked={marked} whose={friendly ? tt.whose(friendly.name ?? "") : null}
          onMark={markIt} onNote={reader.newSticky} onAsk={() => setPicked({ ...chosen, asked: true })} onShut={letGo}
        />
      )}
      </div>
      {whole && <PartEnd book={book} reader={reader} state={state} part={part} shared={shared} words={tt} />}
    </article>
  );
}
