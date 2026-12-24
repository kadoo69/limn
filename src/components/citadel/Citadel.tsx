"use client";

import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { langOfText } from "@/lib/client/levels";
import type { SceneCitadel, SceneTower } from "@/lib/citadel/types";
import { Back, Between, Front, Glow, Ground, lightOf, peopleOf, Tower } from "./Building";
import b from "./Building.module.css";
import s from "./Citadel.module.css";
import { COVER, PAGE, placeOf, STOREY, WINDOW, windowOf } from "./layout";
import { useCamera } from "./useCamera";
import { say } from "./words";

interface Props {
  citadel: SceneCitadel;
  onRoom: (nodeId: string) => void;
  /** The room the reader stands before. The view moves to its window. */
  chosen: string | null;
  /** The view waits at the gate. */
  gate?: boolean;
  /** The chosen room's object has been picked up, so its place in the window is empty. */
  taken?: boolean;
  /** The names of the parts are left out, and no window can be pressed. */
  hush?: boolean;
  /** Set when it already stood in a wider picture: it does not rise again, and has no sky of its own. */
  bare?: boolean;
  children?: ReactNode;
}

/** The air is warmer the more lamps are lit. Only by lamplight. */
const glow = ({ towers }: SceneCitadel) => {
  const rooms = towers.flatMap((t) => t.rooms);
  return rooms.filter((r) => lightOf(r) === "bright").length / Math.max(1, rooms.length);
};
/** The room, if it is in this tower. The others need not be drawn again. */
const within = (tower: SceneTower, nodeId: string | null) => (tower.rooms.some((r) => r.nodeId === nodeId) ? nodeId : null);
const part = (v: number, of: number) => `${(v / of) * 100}%`;

/** One book as a place. Its parts are towers and its ideas are windows, standing up out of the open book. */
export function Citadel({ citadel, onRoom, chosen, gate = false, taken = false, hush = false, bare = false, children }: Props) {
  const camera = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<string | null>(null);
  const { bookId, towers } = citadel;
  const place = placeOf(citadel);
  const people = peopleOf(citadel);
  const { w, h, ground } = place;
  useCamera(camera, view, w, chosen ? windowOf(citadel, place, chosen) : gate ? { x: w / 2, y: ground - 70 } : null, gate && !chosen);

  // The sheets nearer the eye shift a little more than the ones behind, the way paper does when you move your head.
  const lean = (to: number) => view.current?.querySelectorAll<HTMLElement>("[data-near]").forEach((sheet) => {
    sheet.style.willChange = to ? "transform" : "";
    sheet.style.transform = to ? `translateX(${(to * Number(sheet.dataset.near)).toFixed(2)}px)` : "";
  });
  const move = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && !chosen && !gate) lean(0.5 - e.clientX / window.innerWidth);
  };
  const box = `0 0 ${w} ${h}`;
  const seen = over ? citadel.towers.flatMap((t) => t.rooms).find((r) => r.nodeId === over)?.title : null;

  return (
    <section className={`${s.stage} ${b.tones}`} data-lamplit data-bare={bare} aria-label={say.citadel(citadel.towers)} onPointerMove={move} onPointerLeave={() => lean(0)}>
      <div ref={camera} className={s.camera}>
        <div ref={view} className={s.view} style={{ "--ratio": w / h, "--foot": part(ground, h) } as CSSProperties}>
          <svg className={s.sheet} viewBox={box} aria-hidden="true"><Glow />{!bare && <circle className={s.sky} cx={w / 2} cy={ground - 440} r="420" />}<circle className={s.air} style={{ opacity: glow(citadel) }} cx={w / 2} cy={ground - 340} r="900" fill="url(#citadel-air)" /><Ground bookId={bookId} place={place} /></svg>
          <svg className={s.sheet} data-near="-7" data-rises style={{ "--i": 0 } as CSSProperties} viewBox={box} aria-hidden="true"><Back bookId={bookId} place={place} /></svg>
          <svg className={s.sheet} data-rises style={{ "--i": 1 } as CSSProperties} viewBox={box} aria-hidden="true"><Between place={place} /></svg>
          {place.towers.map((at) => (
            <svg key={at.index} className={s.sheet} data-rises style={{ "--i": 2 + at.index } as CSSProperties} viewBox={box} aria-hidden="true">
              <Tower bookId={bookId} tower={towers[at.index]} place={place} at={at} near people={people} over={within(towers[at.index], over)} taken={within(towers[at.index], taken ? chosen : null)} />
            </svg>
          ))}
          <svg className={s.sheet} data-near="9" data-rises style={{ "--i": 3 + place.towers.length } as CSSProperties} viewBox={box} aria-hidden="true"><Front bookId={bookId} place={place} /></svg>
          {/* One list of doors for the hand, the keyboard and the ear. Each lies over its window. */}
          <div inert={hush || chosen !== null || gate}>
            {place.towers.map((at) => {
              const tower = citadel.towers[at.index];
              return tower.rooms.map((room, floor) => (
                <button
                  key={room.nodeId} type="button" data-room={room.nodeId} className={s.door} lang={langOfText(room.title, "en-IN")} aria-disabled={!room.open} aria-label={say.room(room, tower.title, floor)}
                  style={{ left: part(at.x - WINDOW.w / 2 - 8, w), top: part(at.sills[floor] - WINDOW.h - 10, h), width: part(WINDOW.w + 16, w), height: part(STOREY - 12, h) }}
                  onClick={() => { lean(0); if (room.open) onRoom(room.nodeId); }} onPointerEnter={() => setOver(room.nodeId)} onPointerLeave={() => setOver(null)} onFocus={() => setOver(room.nodeId)} onBlur={() => setOver(null)}
                />
              ));
            })}
          </div>
          {!hush && (
            <ol className={s.names} aria-hidden="true" style={{ top: part(ground + PAGE + COVER + 16, h) }}>
              {place.towers.map((at) => <li key={at.index} lang={langOfText(citadel.towers[at.index].title, "en-IN")} style={{ left: part(at.x, w), width: part(place.towers.length > 3 ? 222 : 244, w) }}>{citadel.towers[at.index].title}</li>)}
            </ol>
          )}
        </div>
      </div>
      {!hush && !chosen && !gate && <p className={s.seen} data-on={Boolean(seen)} aria-hidden="true">{seen}</p>}
      {children}
    </section>
  );
}
