"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { PalaceBook } from "@/lib/citadel/book";
import type { SceneRoom } from "@/lib/citadel/types";
import { citadelOf } from "@/lib/client/citadel";
import { palaceOf } from "@/lib/client/palace";
import { Grounds } from "./Grounds";
import { Inside } from "./Inside";
import s from "./palace.module.css";
import { Together } from "./Together";
import { tell } from "./words";
import { unlit, viewsOf, withRoom } from "./views";
import { bookPath, cityPath, goOut, type Way } from "./way";

/** A room that was just filled. The view goes out to the city with its window still dark, and then the window lights. */
interface Kindled { bookId: string; nodeId: string; fromPage: boolean; light: "out" | "dim" | "bright" }

/** When the flight out has begun, and when a city that was not there yet has stood up. */
const IN_FLIGHT_MS = 620;
const STOOD_UP_MS = 2_900;
const CATCH_MS = 170;

export function MyPalace({ shelf, way }: { shelf: PalaceBook[]; way: Way }) {
  const [palace] = useState(() => palaceOf(shelf));
  const entries = useSyncExternalStore(palace.subscribe, palace.get, palace.getOnServer);
  const [kindled, setKindled] = useState<Kindled | null>(null);
  const entry = entries.find((e) => e.book.plan.bookId === way.bookId);
  const lost = way.bookId !== null && !entry;
  useEffect(() => { if (lost) goOut(cityPath(false)); }, [lost]);
  useKindling(kindled, way.bookId, setKindled);

  const seen = useMemo(() => {
    if (!kindled || kindled.light === "bright") return entries;
    const held = (room: SceneRoom): SceneRoom => ({ ...room, lamps: room.lamps.map((l) => ({ ...l, lit: l.lit === "bright" ? kindled.light : l.lit })) });
    return entries.map((e) => (e.book.plan.bookId === kindled.bookId ? { ...e, scene: withRoom(e.scene, kindled.nodeId, held) } : e));
  }, [entries, kindled]);

  const open = entry ? way.bookId : null;
  return (
    <>
      <Grounds books={seen} open={open} example={false}>
        {(straight) => entry && (
          <MyBook key={way.bookId} book={entry.book} way={way} straight={straight} onKept={(nodeId) => {
            setKindled({ bookId: entry.book.plan.bookId, nodeId, fromPage: way.fromPage, light: "out" });
            goOut(cityPath(false));
          }} />
        )}
      </Grounds>
      {open === null && <h1 className="unseen">{tell.palace}</h1>}
      {entries.length === 0 && <Beginning />}
      {open === null && kindled && <p className="unseen" role="status">{kindled.light === "bright" ? tell.lit : ""}</p>}
      {open === null && kindled?.fromPage && kindled.light === "bright" && <nav className={s.back}><button type="button" className="link onward" onClick={() => history.back()}>{tell.backToPage}</button></nav>}
    </>
  );
}

/** Lights the window once the city can be seen. The lamp itself is already kept, so nothing is lost if the reader goes on at once. */
function useKindling(kindled: Kindled | null, bookId: string | null, set: (next: Kindled | null) => void) {
  useEffect(() => {
    if (!kindled || kindled.light === "bright") return;
    if (kindled.light === "dim") {
      const caught = setTimeout(() => set({ ...kindled, light: "bright" }), CATCH_MS);
      return () => clearTimeout(caught);
    }
    if (bookId !== null) return;
    // The city says when it is there. The flat one, for a browser without WebGL, always is.
    const stands = () => document.querySelector("[data-ready='true'], [data-road]") !== null;
    const wait = stands() ? IN_FLIGHT_MS : STOOD_UP_MS;
    let since: number | null = null;
    const look = setInterval(() => {
      if (!stands()) return;
      since ??= performance.now();
      if (performance.now() - since >= wait) set({ ...kindled, light: "dim" });
    }, 60);
    return () => clearInterval(look);
  }, [kindled, bookId, set]);
}

function MyBook({ book, way, straight, onKept }: { book: PalaceBook; way: Way; straight: boolean; onKept: (nodeId: string) => void }) {
  const { bookId } = book.plan;
  const [store] = useState(() => citadelOf(book.plan));
  const state = useSyncExternalStore(store.subscribe, store.get, store.getOnServer);
  const { rooms, friends, shared, trouble, waiting, safe } = state;
  const scene = useMemo(() => unlit(state.scene), [state.scene]);
  const views = useMemo(() => viewsOf(book, scene, rooms, friends, shared?.tint), [book, scene, rooms, friends, shared]);
  const notice = !safe ? tell.unsafe : trouble === "gone" ? tell.gone : trouble === "offline" && waiting ? tell.offline
    : !scene.towers.some((t) => t.rooms.some((r) => r.open)) ? tell.allShut : Object.keys(rooms).length === 0 ? tell.openRooms : null;
  return (
    <Inside
      book={book} scene={scene} rooms={views} way={way} straight={straight} notice={notice}
      onAnswer={store.recall}
      onKeep={(nodeId, room) => {
        const first = !Object.hasOwn(rooms, nodeId);
        const problem = store.fill(nodeId, room);
        // Saying the idea in their own words is the first time they recall it, so the lamp is lit until tomorrow.
        if (problem === null && first) { store.recall(nodeId, true); onKept(nodeId); }
        return problem;
      }}
      friends={{ label: friends.length ? tell.withNames(friends.map((f) => f.name)) : tell.withFriends, view: <Together book={book} store={store} state={state} onBack={() => goOut(bookPath(false, bookId))} /> }}
    />
  );
}

/** Nothing has been read yet. The book lies open, and there is ground to build on. */
function Beginning() {
  return (
    <div className={s.beginning}>
      <p>{tell.beginning}</p>
      <div className={s.ways}>
        <Link className="press" href="/read/seneca-shortness-of-life?start">{tell.begin}</Link>
        <Link className="link" href={cityPath(true)}>{tell.seeOne}</Link>
      </div>
    </div>
  );
}
