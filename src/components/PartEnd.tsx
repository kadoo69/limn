"use client";

import Link from "next/link";
import { useCallback, useSyncExternalStore, type ReactNode } from "react";
import { roomToFill, watchPassed } from "@/lib/client/passed";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { firstLinesOf } from "@/lib/client/readOn";
import type { Part } from "@/lib/client/sittings";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { roomPath } from "./palace/way";
import { Corner } from "./Corner";
import { ReadAgain } from "./ReadAgain";
import { StillThink } from "./StillThink";
import { isStory } from "@/lib/client/story";
import { StoryEnd } from "./story/StoryEnd";
import type { CompanyState } from "./together/company";
import { firstWaiting, Waiting } from "./together/Waiting";
import type { TogetherWords } from "./together/words";

interface Props { book: BookGraph; reader: Reader; state: ReaderState; part: Part | null; shared: CompanyState; words: TogetherWords; onInvite: () => void }

const NOBODY: string[] = [];

export function PartEnd(props: Props) {
  return isStory(props.book) ? <StoryEnd {...props} /> : <IdeasEnd {...props} />;
}

/** Where a part ends: what comes next with one button to go there, and under it the other things to do, each saying what it does. */
function IdeasEnd({ book, reader, state, part, shared, words, onInvite }: Props) {
  const t = state.words;
  const next = reader.partAfter();
  const waiting = next && firstWaiting(next, shared);
  const at = part ? reader.parts.indexOf(part) : -1;
  const left = reader.parts.slice(at + 1);
  // An idea can be kept once its line has been read, and only one from this part.
  const ideas = part?.topic.nodeIds ?? NOBODY;
  const room = useSyncExternalStore(useCallback((tell: () => void) => watchPassed(tell), []), () => roomToFill(book.id, ideas), () => null);
  const keep = room && `${roomPath(false, book.id, room)}&from`;
  const kept = shared.mates.length > 0 && !shared.example ? words.keepShared : t.keepOneNote;
  const stayed = <Way name={t.sayWhatStayed} does={t.sayWhatStayedNote} onPress={() => (part ? reader.ask(part.topic.id, true) : reader.askEverything())} />;
  const friend = shared.phase === "alone" && <Way name={words.withFriend} does={words.withFriendNote} onPress={onInvite} />;
  return (
    <footer className="page-end">
      <div className="page-last">
        {part && <p className="end-of">{next ? t.endOfPart(at + 1) : t.endOfBook}</p>}
        {next ? (
          <>
            <div className="end-next">
              {/* The next page is already there. All of it is one button. */}
              <button type="button" className="next-page" onClick={() => reader.read(next.topic.id)}>
                <span className="quiet">{t.partsLeft(left.length, t.minutes(left.reduce((sum, p) => sum + p.minutes, 0)))}</span>
                <span className="next-title" lang={book.language}>{next.topic.title}</span>
                <span className="next-lines" lang={book.language} aria-hidden="true">{typeset(firstLinesOf(next))}</span>
                <span className="press">{t.readNext}</span>
              </button>
              {waiting && <Waiting first={waiting} words={words} onOpen={() => reader.read(next.topic.id)} />}
            </div>
            <ul className="end-ways">
              {keep && <Way name={t.keepOne} does={kept} href={keep} />}
              {stayed}
              {friend}
            </ul>
            <ReadAgain words={t} />
          </>
        ) : (
          <>
            <StillThink book={book} reader={reader} state={state} />
            {keep
              ? <div className="end-keep"><Link className="press" href={keep}>{t.keepOne}</Link><p className="quiet">{kept}</p></div>
              : <div className="end-keep"><button type="button" className="press" onClick={reader.contents}>{t.contents}</button><p className="quiet">{t.contentsNote}</p></div>}
            <ul className="end-ways">
              {stayed}
              {friend}
              <Way name={t.intoStory} does={t.intoStoryNote} href="/#stories" />
            </ul>
          </>
        )}
        {next && <Corner label={t.turnPage} friend={waiting && waiting.mate} onTurn={() => reader.read(next.topic.id)} />}
      </div>
    </footer>
  );
}

/** One more thing to do here. The name can be pressed, and the line under it says what happens then. */
function Way({ name, does, href, onPress }: { name: string; does: string; href?: string; onPress?: () => void }) {
  const inside: ReactNode = <><span className="link">{name}</span><small>{does}</small></>;
  return <li>{href ? <Link href={href}>{inside}</Link> : <button type="button" onClick={onPress}>{inside}</button>}</li>;
}
