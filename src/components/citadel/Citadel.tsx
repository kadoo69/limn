"use client";

import { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from "react";
import { langOfText } from "@/lib/client/levels";
import type { SceneCitadel, SceneRoom, SceneTower } from "@/lib/citadel/types";
import type { InsideSpec, Near, RoomLook } from "@/lib/client/city/inside";
import { lampStore } from "@/lib/client/lamp";
import type { Shot, Stage } from "./camera";
import { Back, Between, Front, Glow, Ground, lightOf, peopleOf, Things, Tower } from "./Building";
import b from "./Building.module.css";
import s from "./Citadel.module.css";
import { COVER, PAGE, placeOf, STOREY, WINDOW, windowOf } from "./layout";
import { useCamera } from "./useCamera";
import { say } from "./words";
import { World } from "./world";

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
  /** The window to go to next. It holds an ember. */
  next?: string | null;
  /** What pressing a window does, in a few words. Without it the window says nothing. */
  promise?: (nodeId: string) => string;
  /** A window whose line has not been read was pressed. */
  onShut?: (nodeId: string) => void;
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

/** A window that can be filled is not quite dark, and the one to go to next is a little brighter. */
const GLOW = { bright: 1, dim: 0.4, out: 0, empty: 0.09, shut: 0 };
const NEXT = 0.5;
/** Before one window, those above and below it burn low, so that they do not shine through the words. */
const ASIDE = 0.1;
const lookOf = (room: SceneRoom, next: string | null): RoomLook => { const light = lightOf(room); return { light: room.nodeId === next ? Math.max(NEXT, GLOW[light]) : GLOW[light], look: light === "shut" ? "shut" : room.object || room.read ? "thing" : "bare" }; };
const quiet = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The same place in depth, behind the buttons. Null until the reader stands in it, and "flat" where it can only be drawn. */
function useDepth(citadel: SceneCitadel, chosen: string | null, next: string | null, holder: RefObject<HTMLDivElement | null>) {
  const world = useContext(World);
  const [near, setNear] = useState<Near | null>(null);
  const [there, setThere] = useState(false);
  const [failed, setFailed] = useState(false);
  const lamp = useSyncExternalStore(lampStore.subscribe, lampStore.get, lampStore.getOnServer);
  const spec: InsideSpec = { key: JSON.stringify([citadel.bookId, citadel.towers.map((t) => t.rooms.map((r) => r.nodeId)), citadel.joins]), bookId: citadel.bookId, place: placeOf(citadel), rooms: citadel.towers.flatMap((t) => { const at = within(t, chosen); return t.rooms.map((r) => { const own = lookOf(r, next); return at && r.nodeId !== at ? { ...own, light: Math.min(own.light, ASIDE) } : own; }); }) };
  const latest = useRef({ spec, lamp });
  useEffect(() => { latest.current = { spec, lamp }; });
  const shot = useRef<[Stage, Shot] | null>(null);
  const flat = world === "flat" || failed;

  useEffect(() => {
    if (world === "coming" || flat) return;
    const cancel = new AbortController();
    let made: Near | null = null;
    void (async () => {
      try {
        const now = latest.current;
        made = world ? await world.enter(now.spec) : await (await import("@/lib/client/city/alone")).standAlone(holder.current!, now.spec, { night: now.lamp, quiet: quiet(), signal: cancel.signal, onLost: () => setFailed(true) });
        if (cancel.signal.aborted) return made.leave();
        if (shot.current) made.look(...shot.current);
        setNear(made);
        await made.there;
        if (!cancel.signal.aborted) setThere(true);
      } catch (error) {
        if (cancel.signal.aborted) return;
        if (process.env.NODE_ENV === "development") console.warn(error);
        setFailed(true);
      }
    })();
    return () => { cancel.abort(); made?.leave(); setNear(null); setThere(false); };
  }, [world, flat, spec.key, holder]);

  const rooms = JSON.stringify(spec.rooms);
  useEffect(() => near?.dress(JSON.parse(rooms) as RoomLook[]), [near, rooms]);
  useEffect(() => near?.lamp(lamp), [near, lamp]);
  const look = useCallback((stage: Stage, next: Shot) => { shot.current = [stage, next]; near?.look(stage, next); }, [near]);
  return { near, there, flat, look, own: world === null };
}

/** As many towers as can stand side by side and still have windows wide enough for a thumb. */
const ABREAST = 7;
/** A long book is seen one stretch of its parts at a time, in the order of the book. */
function stretches(citadel: SceneCitadel): SceneCitadel[] {
  const { towers } = citadel;
  if (towers.length <= ABREAST) return [citadel];
  const count = Math.ceil(towers.length / (ABREAST - 1));
  const from = (i: number) => Math.round((towers.length * i) / count);
  return Array.from({ length: count }, (_, i) => ({ ...citadel, towers: towers.slice(from(i), from(i + 1)) }));
}

/** One book as a place. Its parts are towers and its ideas are windows, standing up out of the open book. */
export function Citadel({ citadel: whole, onRoom, chosen, gate = false, taken = false, hush = false, bare = false, next = null, promise, onShut, children }: Props) {
  const camera = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<string | null>(null);
  const all = useMemo(() => stretches(whole), [whole]);
  // It opens where the reader has got to in the book.
  const [stretch, setStretch] = useState(() => Math.max(0, all.findLastIndex((c) => c.towers.some((t) => t.rooms.some((r) => r.open)))));
  const has = chosen === null ? -1 : all.findIndex((c) => c.towers.some((t) => within(t, chosen)));
  if (has >= 0 && has !== stretch) setStretch(has);
  const citadel = all[has >= 0 ? has : Math.min(stretch, all.length - 1)];
  const { bookId, towers } = citadel;
  const place = placeOf(citadel);
  const holder = useRef<HTMLDivElement>(null);
  const { near, there, flat, look, own } = useDepth(citadel, chosen, next, holder);
  const people = peopleOf(citadel);
  const { w, h, ground } = place;
  useCamera(camera, view, w, chosen ? windowOf(citadel, place, chosen) : gate ? { x: w / 2, y: ground - 70 } : null, gate && !chosen, look);
  const numbers = useMemo(() => new Map(towers.flatMap((t) => t.rooms).map((r, i) => [r.nodeId, i])), [towers]);
  useEffect(() => near?.touch(over === null ? null : (numbers.get(over) ?? null)), [near, over, numbers]);

  // The sheets nearer the eye shift a little more than the ones behind, the way paper does when you move your head.
  const lean = (to: number) => view.current?.querySelectorAll<HTMLElement>("[data-near]").forEach((sheet) => {
    sheet.style.willChange = to ? "transform" : "";
    sheet.style.transform = to ? `translateX(${(to * Number(sheet.dataset.near)).toFixed(2)}px)` : "";
  });
  const move = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && !chosen && !gate) lean(0.5 - e.clientX / window.innerWidth);
  };
  const box = `0 0 ${w} ${h}`;
  /** The window under the hand, and where its slip of paper stands. */
  const seen = over && promise && !hush && !chosen && !gate ? place.towers.flatMap((at) => towers[at.index].rooms.map((room, floor) => ({ room, x: at.x, y: at.sills[floor] - WINDOW.h - 14 }))).find(({ room }) => room.nodeId === over) : undefined;

  return (
    <section className={`${s.stage} ${b.tones}`} data-lamplit data-bare={bare} data-deep={!flat} data-there={there} data-chosen={chosen !== null} aria-label={say.citadel(citadel.towers)} onPointerMove={move} onPointerLeave={() => lean(0)}>
      {own && !flat && <div ref={holder} className={s.depth} aria-hidden="true" />}
      <div ref={camera} className={s.camera}>
        <div ref={view} className={s.view} style={{ "--ratio": w / h, "--foot": part(ground, h) } as CSSProperties}>
          {flat ? <>
            <svg className={s.sheet} viewBox={box} aria-hidden="true"><Glow />{!bare && <circle className={s.sky} cx={w / 2} cy={ground - 440} r="420" />}<circle className={s.air} style={{ opacity: glow(citadel) }} cx={w / 2} cy={ground - 340} r="900" fill="url(#citadel-air)" /><Ground bookId={bookId} place={place} /></svg>
            <svg className={s.sheet} data-near="-7" data-rises style={{ "--i": 0 } as CSSProperties} viewBox={box} aria-hidden="true"><Back bookId={bookId} place={place} /></svg>
            <svg className={s.sheet} data-rises style={{ "--i": 1 } as CSSProperties} viewBox={box} aria-hidden="true"><Between place={place} /></svg>
            {place.towers.map((at) => (
              <svg key={at.index} className={s.sheet} data-rises style={{ "--i": 2 + at.index } as CSSProperties} viewBox={box} aria-hidden="true">
                <Tower bookId={bookId} tower={towers[at.index]} place={place} at={at} near people={people} over={within(towers[at.index], over)} taken={within(towers[at.index], taken ? chosen : null)} />
              </svg>
            ))}
            <svg className={s.sheet} data-near="9" data-rises style={{ "--i": 3 + place.towers.length } as CSSProperties} viewBox={box} aria-hidden="true"><Front bookId={bookId} place={place} /></svg>
          </> : <>
            <svg className={s.light} aria-hidden="true"><Glow /></svg>
            {there && <svg className={s.sheet} viewBox={box} aria-hidden="true">{place.towers.map((at) => <Things key={at.index} tower={towers[at.index]} at={at} people={people} over={within(towers[at.index], over)} taken={within(towers[at.index], taken ? chosen : null)} chosen={within(towers[at.index], chosen)} />)}</svg>}
          </>}
          {/* One list of doors for the hand, the keyboard and the ear. Each lies over its window. */}
          <div inert={hush || chosen !== null || gate}>
            {place.towers.map((at) => {
              const tower = citadel.towers[at.index];
              return tower.rooms.map((room, floor) => (
                <button
                  key={room.nodeId} type="button" data-room={room.nodeId} className={s.door} lang={langOfText(room.title, "en-IN")} aria-disabled={!room.open && !onShut} aria-label={say.room(room, tower.title, floor, langOfText(tower.title, "en-IN").startsWith("hi") ? "hi" : "en")}
                  style={{ left: part(at.x - WINDOW.w / 2 - 8, w), top: part(at.sills[floor] - WINDOW.h - 10, h), width: part(WINDOW.w + 16, w), height: part(STOREY - 12, h) }}
                  onClick={() => { lean(0); if (room.open) onRoom(room.nodeId); else onShut?.(room.nodeId); }} onPointerEnter={() => setOver(room.nodeId)} onPointerLeave={() => setOver(null)} onFocus={() => setOver(room.nodeId)} onBlur={() => setOver(null)}
                />
              ));
            })}
          </div>
          {!hush && (
            <ol className={s.names} aria-hidden="true" style={{ top: part(ground + PAGE + COVER + 16, h) }}>
              {place.towers.map((at) => <li key={at.index} lang={langOfText(citadel.towers[at.index].title, "en-IN")} style={{ left: part(at.x, w), width: part(place.towers.length > 3 ? 222 : 244, w) }}>{citadel.towers[at.index].title}</li>)}
            </ol>
          )}
          {seen && (
            <p className={s.card} aria-hidden="true" style={{ "--x": part(seen.x, w), top: part(seen.y, h) } as CSSProperties}>
              {seen.room.title && <b lang={langOfText(seen.room.title, "en-IN")}>{seen.room.title}</b>}<span data-open={seen.room.open}>{promise!(seen.room.nodeId)}</span>
            </p>
          )}
        </div>
      </div>
      {all.length > 1 && !hush && !chosen && !gate && (
        <nav className={s.turns} aria-label={say.stretches}>
          <button type="button" className="link" disabled={stretch === 0} onClick={() => setStretch(stretch - 1)}>{say.earlier}</button>
          <button type="button" className="link" disabled={stretch >= all.length - 1} onClick={() => setStretch(stretch + 1)}>{say.later}</button>
        </nav>
      )}
      {children}
    </section>
  );
}
