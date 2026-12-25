"use client";

import { AnimatePresence, motion, MotionConfig } from "motion/react";
import type { CSSProperties, ReactNode } from "react";
import { hand } from "@/components/home/hand";
import { langOfText } from "@/lib/client/levels";
import { shorten } from "@/lib/client/lastRead";
import { typeset } from "@/lib/client/typeset";
import type { Light } from "./Building";
import { recess, standing } from "./Building";
import b from "./Building.module.css";
import { LanternMark } from "./lanterns";
import { WINDOW } from "./layout";
import { objectOf, PaperObject } from "./objects";
import { opening } from "./openings";
import { recipeOf } from "./recipes";
import s from "./Room.module.css";
import { say } from "./words";

/** What one person put in a room, and why. */
export interface RoomWords { name: string; tint: number; object: string | null; words: string }
export interface RoomView {
  nodeId: string;
  title: string;
  /** The part the room belongs to, and its floor, counted from the ground. */
  part: string; floor: number;
  /** The author's exact words. */
  line: string; page: number | null;
  light: Light;
  /** Null until the reader has put something here. Until then nobody else's words are shown. */
  mine: RoomWords | null;
  friends: RoomWords[];
}

interface Props {
  bookId: string;
  room: RoomView;
  turned: boolean;
  onTurn: () => void;
  onPage: (nodeId: string) => void;
  /** On a walk the name of the idea is kept back until the object is turned over. */
  hush?: boolean;
  /** What the reader can do next. */
  foot: ReactNode;
  /** Shown in an empty room, such as a way to choose an object. */
  children?: ReactNode;
}

const HALF = 0.3;

/** Standing before one window. The object to turn over is the one drawn in the citadel. It is lifted out only while it turns, so at rest nothing lies between the reader and the place. */
export function Room({ bookId, room, turned, onTurn, onPage, hush = false, foot, children }: Props) {
  const { nodeId, title, part, floor, mine } = room;
  const lang = langOfText(title, "en-IN");
  const { head } = recipeOf(bookId);
  const [x, sill] = [WINDOW.w / 2, WINDOW.h];
  return (
    <MotionConfig reducedMotion="user">
      <div className={`${s.room} ${hand}`}>
        <header className={s.where} aria-live="polite">
          <p>{say.where(part, floor, langOfText(part, "en-IN").startsWith("hi") ? "hi" : "en")}</p>
          {!hush && !turned && <h2 lang={lang}>{title}</h2>}
          {!hush && !mine && room.line && <blockquote lang={langOfText(room.line, "en-IN")}>{typeset(shorten(room.line))}</blockquote>}
        </header>
        <div className={s.space}>
          {mine && (
            <motion.button
              key={nodeId} type="button" className={s.front} onClick={onTurn} inert={turned} aria-label={`${say.object(mine.object)}. ${say.turnOver}`}
              initial={false} animate={{ rotateY: turned ? 90 : 0, opacity: turned ? 1 : 0 }}
              transition={turned ? { duration: HALF, ease: [0.6, 0, 1, 0.6], opacity: { duration: 0 } } : { duration: HALF * 1.6, ease: [0, 0.5, 0.2, 1], delay: HALF, opacity: { duration: 0, delay: HALF * 2.6 } }}
            >
              <svg viewBox={`0 0 ${WINDOW.w} ${WINDOW.h}`} aria-hidden="true">
                <path className={b.pane} data-light={room.light} d={opening(head, x, sill)} />
                <g className={b.thing} data-light={room.light}><g transform={standing(x, sill)}>{objectOf(mine.object)?.art}</g></g>
                <path fill="var(--c-cast)" fillRule="evenodd" clipPath="url(#room-pane)" d={recess(head, x, sill)} /><clipPath id="room-pane"><path d={opening(head, x, sill)} /></clipPath>
              </svg>
            </motion.button>
          )}
          <AnimatePresence>{turned && mine && <Back key={nodeId} room={room} mine={mine} lang={lang} onPage={onPage} />}</AnimatePresence>
        </div>
        <footer className={s.foot}>{!mine && (children ?? <p className="quiet">{say.empty}</p>)}{foot}</footer>
      </div>
    </MotionConfig>
  );
}

/** The other side: what each person said, standing on the line it is about. */
function Back({ room, mine, lang, onPage }: { room: RoomView; mine: RoomWords; lang: string; onPage: (nodeId: string) => void }) {
  const all = [mine, ...room.friends];
  return (
    <motion.article
      className={s.back} style={{ "--people": all.length } as CSSProperties} data-many={all.length > 1} aria-label={room.title}
      initial={{ rotateY: -90 }} animate={{ rotateY: 0 }} exit={{ rotateY: -90, transition: { duration: HALF, ease: [0.6, 0, 1, 0.6] } }} transition={{ duration: HALF * 1.7, ease: [0, 0.5, 0.2, 1], delay: HALF }}
    >
      <h2 lang={lang}>{room.title}</h2>
      <ul>
        {all.map((person) => (
          <li key={person.tint}>
            {person.object && <PaperObject id={person.object} className={s.thing} />}
            {all.length > 1 && <p className={s.name}><LanternMark tint={person.tint} />{person.name}</p>}
            <p className={s.words} lang={langOfText(person.words, "en-IN")}>{typeset(person.words)}</p>
          </li>
        ))}
      </ul>
      <blockquote>
        <p lang={langOfText(room.line, "en-IN")}>“{typeset(room.line)}”</p>
        <button type="button" className="link onward" onClick={() => onPage(room.nodeId)}>{say.page(room.page)}</button>
      </blockquote>
    </motion.article>
  );
}
