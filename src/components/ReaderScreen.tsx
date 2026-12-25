"use client";

import { startTransition, useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { whereItWillLie } from "@/lib/client/bookFlight";
import type { ExampleAnswer } from "@/lib/client/chapter";
import { levelOf } from "@/lib/client/levels";
import type { HardWord } from "@/lib/client/hardWords";
import { noOwnWords, readOwnWords, requestWordsForPart, watchOwnWords } from "@/lib/client/ownWords";
import { Reader } from "@/lib/client/reader";
import type { BookGraph } from "@/lib/types";
import { AskScreen } from "./AskScreen";
import { ChapterText } from "./ChapterText";
import { Contents, TopicList } from "./Contents";
import { clothOf } from "./Cover";
import { Lamp, LampLight } from "./LampLight";
import { LiveInkCursor } from "./LiveInkCursor";
import { ReaderHeader } from "./ReaderHeader";
import { ReadingBar } from "./ReadingBar";
import { Facing } from "./Facing";
import { Place } from "./Place";
import { FinishHead, FinishRest } from "./Receipt";
import { Company } from "./together/company";
import { Invited } from "./together/Invited";
import { Readers } from "./together/Readers";
import { togetherWords } from "./together/words";
import { useQuiet } from "./useQuiet";

const NO_WORDS: HardWord[] = [];
const NONE: ExampleAnswer[] = [];

export function ReaderScreen({ book, examples = NONE, hard = NO_WORDS, arrived = false }: { book: BookGraph; examples?: ExampleAnswer[]; /** The hard words of this book, with their meanings. */ hard?: HardWord[]; /** True when a friend just joined a shared own book and should jump to where their friend is reading. */ arrived?: boolean }) {
  const [reader] = useState(() => new Reader(book, false, clothOf(book.id).cloth));
  const state = useSyncExternalStore(reader.subscribe, reader.getShown, reader.getShown);
  const ownHard = useSyncExternalStore(watchOwnWords, () => (book.sourceType === "sample" ? noOwnWords() : readOwnWords(book.id)), noOwnWords);
  // Whoever reads along. Its connection opens before the reader looks at the address, so an example can begin at its line.
  const [company] = useState(() => new Company(book));
  const shared = useSyncExternalStore(company.subscribe, company.get, company.getOnServer);
  const [invitation, setInvitation] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const invite = useCallback(() => setAsked(true), []);
  useEffect(() => {
    const close = company.open();
    const alone = reader.shareWith(company);
    const address = new URLSearchParams(location.search);
    if (address.has("example")) company.meetExample();
    const link = address.get("with");
    const known = company.get().id;
    for (const done of ["example", ...(link === known ? ["with"] : [])]) address.delete(done);
    history.replaceState(history.state, "", location.pathname + (address.size > 0 ? `?${address}` : ""));
    if (link && link !== known) startTransition(() => setInvitation(link));
    return () => {
      close();
      alone();
    };
  }, [company, reader]);
  useEffect(() => reader.mount(), [reader]);
  const { phase, session, words } = state;
  const open = phase === "recall" && (state.passageId !== null || state.openPage !== null);
  const { quiet, called } = useQuiet((phase === "reading" && !state.note && !asked && state.aloud !== "paused") || state.busy === "listening", phase === "reading");
  // Somebody who came by a friend's link starts where that friend is reading, or else at the beginning.
  const [arriving, setArriving] = useState(arrived);
  const cameIn = (joined: boolean) => {
    setInvitation(null);
    setArriving(joined);
    history.replaceState(history.state, "", location.pathname);
  };
  const friendAt = shared.mates.find((m) => m.place?.at)?.place?.at ?? null;
  useEffect(() => {
    if (!arriving) return;
    const go = () => {
      setArriving(false);
      if (friendAt) return reader.goTo(friendAt);
      const first = reader.upcoming();
      if (first && reader.getState().phase !== "reading") reader.read(first.topic.id);
    };
    // The friend's place comes a moment after the door has opened.
    const timer = setTimeout(go, friendAt ? 60 : 2_500);
    return () => clearTimeout(timer);
  }, [arriving, friendAt, reader]);
  // Away from the text, friends no longer see a marker.
  useEffect(() => {
    if (phase !== "reading") company.at({ part: null, at: null, writing: null });
  }, [company, phase]);
  // Marks beside the list step aside while the book is open over it.
  useEffect(() => reader.pen.refresh(), [reader, open]);

  // The control that was pressed is gone with its screen, so the keyboard starts again at the top of the new one.
  const place = phase === "reading" ? `part-${state.part}` : phase;
  const main = useRef<HTMLElement>(null);
  const shown = useRef(place);
  useEffect(() => {
    if (shown.current !== place) main.current?.focus({ preventScroll: true });
    shown.current = place;
  }, [place]);

  useEffect(() => {
    if (phase !== "contents") return;
    const calm = setTimeout(whereItWillLie, 900);
    return () => clearTimeout(calm);
  }, [phase, state.textSize]);

  // Ask for hard words on brought books as each part opens, without holding up the page.
  useEffect(() => {
    if (book.sourceType === "sample" || phase !== "reading") return;
    requestWordsForPart(book, reader.parts, state.part);
  }, [book, phase, state.part, reader]);

  // Where the reader stopped is noted once the page rests. The picture and its light follow the scroll by themselves, in Place.module.css.
  useEffect(() => {
    if (phase !== "reading") return;
    let kept = 0;
    const rests = () => {
      clearTimeout(kept);
      kept = window.setTimeout(reader.keepStop, 400);
    };
    rests();
    window.addEventListener("scroll", rests, { passive: true });
    return () => {
      clearTimeout(kept);
      window.removeEventListener("scroll", rests);
    };
  }, [phase, state.part, reader]);

  const total = book.nodes.reduce((sum, n) => sum + levelOf(session, n.id), 0);
  const filled = book.nodes.length > 0 ? total / (book.nodes.length * 5) : 0;
  // The morning arrives as the chapter is remembered.
  const dawn = phase === "finish" ? 0.3 + 0.3 * filled : 0.16 + 0.4 * filled;

  return (
    <div
      className="reader" lang={words.lang} data-aloud={state.aloud ?? undefined} data-dive={(state.dive && !state.dive.over) || (state.skip && !state.skip.over) ? "" : undefined} data-phase={phase} data-busy={state.busy} data-open={open} data-quiet={quiet} data-text-size={state.textSize}
      style={{ "--cloth": clothOf(book.id).cloth, "--cloth-deep": clothOf(book.id).deep } as CSSProperties}
    >
      {phase !== "reading" && phase !== "contents" && <div className="dawn" style={{ "--dawn": dawn } as CSSProperties} aria-hidden="true" />}
      <Place reader={reader} state={state} />
      {phase === "reading" && <Lamp on={words.lampOn} off={words.lampOff} />}
      <ReaderHeader book={book} reader={reader} state={state}>
        {(phase === "reading" || phase === "contents") && <Readers company={company} shared={shared} reader={reader} state={state} asked={asked} onAsked={setAsked} />}
      </ReaderHeader>
      {invitation && <Invited id={invitation} company={company} words={togetherWords(words.lang)} onDone={cameIn} />}
      {/* Keyed by part, so turning to the next one starts at its first line. */}
      <main className="desk" key={place} ref={main} tabIndex={-1}>
        {phase === "contents" && <Contents book={book} reader={reader} state={state} />}
        {phase === "reading" && (
          <>
            <div className="open-book">
              <Facing book={book} reader={reader} state={state} />
              <ChapterText book={book} reader={reader} state={state} company={company} shared={shared} hard={book.sourceType === "sample" ? hard : ownHard} onInvite={invite} />
            </div>
            <div className="depth" aria-hidden="true" />
            <LampLight />
            <div className="falloff" aria-hidden="true" />
            <ReadingBar reader={reader} state={state} called={called && !asked && !state.pad} />
          </>
        )}
        {phase === "recall" && <AskScreen book={book} reader={reader} state={state} examples={examples} />}
        {phase === "finish" && session && (
          <>
            <FinishHead book={book} reader={reader} state={state} session={session} />
            <TopicList book={book} reader={reader} state={state} session={session} />
            <FinishRest book={book} reader={reader} state={state} session={session} />
          </>
        )}
      </main>
      <LiveInkCursor pen={reader.pen} />
    </div>
  );
}