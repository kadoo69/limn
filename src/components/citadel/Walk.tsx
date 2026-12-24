"use client";

import { useEffect, useRef, useState } from "react";
import type { SceneCitadel } from "@/lib/citadel/types";
import { Citadel } from "./Citadel";
import { Room, type RoomView } from "./Room";
import r from "./Room.module.css";
import s from "./Walk.module.css";
import { say } from "./words";

interface Props {
  citadel: SceneCitadel;
  /** The rooms to pass, in order. Rooms with nothing in them are left out by the caller. */
  rooms: RoomView[];
  onAnswer: (nodeId: string, had: boolean) => void;
  onPage: (nodeId: string) => void;
  onLeave: () => void;
  bare?: boolean;
}

/** From the gate through the rooms in order. The view moves from window to window, so the reader always knows where in the place they are. */
export function Walk({ citadel, rooms, onAnswer, onPage, onLeave, bare }: Props) {
  /** -1 is the gate, and one past the last room is the whole place again. */
  const [at, setAt] = useState(-1);
  const [turned, setTurned] = useState(false);
  const foot = useRef<HTMLDivElement>(null);
  const room = rooms[at];

  // The next thing to press is always under the finger, for the hand and for the keyboard.
  useEffect(() => foot.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true }), [at, turned]);
  useEffect(() => {
    const leave = (e: KeyboardEvent) => { if (e.key === "Escape") onLeave(); };
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, [onLeave]);

  const answer = (had: boolean) => {
    onAnswer(room.nodeId, had);
    setTurned(false);
    setAt(at + 1);
  };
  const leave = <button type="button" className={`link ${s.leave}`} onClick={onLeave}>{say.leave}</button>;

  return (
    <Citadel citadel={citadel} chosen={room?.nodeId ?? null} gate={at < 0} taken={turned} onRoom={() => {}} hush bare={bare}>
      {room ? (
        <Room
          key={room.nodeId} bookId={citadel.bookId} room={room} turned={turned} onTurn={() => setTurned(true)} onPage={onPage} hush
          foot={(
            <div ref={foot} className={s.ways}>
              {turned
                ? <><button type="button" className={`press ${s.answer}`} onClick={() => answer(true)}>{say.had}</button><button type="button" className={`press ${s.answer}`} onClick={() => answer(false)}>{say.gone}</button></>
                : <button type="button" className="press" onClick={() => setTurned(true)}>{say.turnOver}</button>}
            </div>
          )}
        />
      ) : (
        <div className={s.say}>
          <header className={r.where}><h2>{at < 0 ? say.gate(rooms.length) : say.end}</h2></header>
          <footer className={r.foot}>
            <p className="quiet">{at < 0 ? say.how : say.endHow}</p>
            <div ref={foot} className={s.ways}><button type="button" className="press" onClick={() => (at < 0 ? setAt(0) : onLeave())}>{at < 0 ? say.goIn : say.done}</button></div>
          </footer>
        </div>
      )}
      {at < rooms.length && leave}
    </Citadel>
  );
}
