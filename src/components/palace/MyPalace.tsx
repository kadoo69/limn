"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { PalaceBook } from "@/lib/citadel/book";
import type { Kindling } from "@/components/citadel/Palace";
import { sceneOf } from "@/lib/citadel/rooms";
import { citadelOf } from "@/lib/client/citadel";
import { readLast, watchLast } from "@/lib/client/lastRead";
import { palaceOf, type PalaceEntry } from "@/lib/client/palace";
import { Foot, Grounds } from "./Grounds";
import { Inside } from "./Inside";
import { countLit, nextStep, roomsIn } from "./next";
import { NextStep } from "./NextStep";
import { Together } from "./Together";
import { tell } from "./words";
import { unlit, viewsOf, withRoom } from "./views";
import { bookPath, cityPath, goOut, type Way } from "./way";

const FIRST = "seneca-shortness-of-life";
/** Whoever has lit this many windows knows what the place is for. */
const FEW = 4;

/** A room that was just filled. The view goes out to the city with its window still dark, a light runs up to it, and it is caught. */
interface Kindled { bookId: string; nodeId: string; fromPage: boolean; caught: boolean }

export function MyPalace({ shelf, way }: { shelf: PalaceBook[]; way: Way }) {
  const router = useRouter();
  const [palace] = useState(() => palaceOf(shelf));
  const entries = useSyncExternalStore(palace.subscribe, palace.get, palace.getOnServer);
  const last = useSyncExternalStore(watchLast, readLast, () => null)?.bookId ?? null;
  const [kindled, setKindled] = useState<Kindled | null>(null);
  const entry = entries.find((e) => e.book.plan.bookId === way.bookId);
  const lost = way.bookId !== null && !entry;
  useEffect(() => { if (lost) goOut(cityPath(false)); }, [lost]);
  // Whoever goes in to a book again has seen it.
  if (kindled && way.bookId !== null && way.room === null) setKindled(null);

  const seen = useMemo(() => {
    if (!kindled || kindled.caught) return entries;
    return entries.map((e) => (e.book.plan.bookId !== kindled.bookId ? e : { ...e, scene: withRoom(e.scene, kindled.nodeId, (room) => ({ ...room, lamps: room.lamps.map((l) => (l.tint === e.tint ? { ...l, lit: "out" as const } : l)) })) }));
  }, [entries, kindled]);
  const beside = useMemo(() => {
    const at = kindled && entries.find((e) => e.book.plan.bookId === kindled.bookId);
    const room = at && roomsIn(at).find((r) => r.nodeId === kindled.nodeId);
    return at ? { mine: { name: tell.you, tint: at.tint }, friends: at.with.filter((f) => room?.lamps.some((l) => l.tint === f.tint && l.lit !== "out")) } : null;
  }, [entries, kindled]);
  const lighting = useMemo((): Kindling | null => (kindled && beside ? { bookId: kindled.bookId, nodeId: kindled.nodeId, people: [beside.mine, ...beside.friends] } : null), [kindled, beside]);

  // Whoever kept the idea with a key goes on with a key.
  const caught = kindled?.caught === true;
  useEffect(() => { if (caught && document.activeElement === document.body) document.querySelector<HTMLElement>("footer .press")?.focus({ preventScroll: true, focusVisible: false } as FocusOptions); }, [caught]);

  const open = entry ? way.bookId : null;
  const { lit } = countLit(entries);
  const next = useMemo(() => nextStep(entries, last), [entries, last]);
  if (entries.length === 0) return <Beginning shelf={shelf} way={way} />;

  const said = beside && [tell.caught, beside.friends.length > 0 && tell.beside(beside.friends.map((f) => f.name))].filter(Boolean).join(" ");
  const foot = kindled && !kindled.caught ? null
    : kindled?.fromPage ? <Foot does={<button type="button" className="press" onClick={() => history.back()}>{tell.readOn}</button>}>{said}</Foot>
    : !next ? <Foot>{tell.again}</Foot>
    : <NextStep begun={entries} next={next} last={last} said={kindled ? said : null} />;
  return (
    <>
      <Grounds told={lit < FEW} books={seen} open={open} way={way} next={kindled ? null : next} kindled={lighting} onKindled={() => setKindled((now) => now && { ...now, caught: true })} foot={foot}>
        {(straight) => entry && (
          <MyBook key={way.bookId} entry={entry} way={way} straight={straight} last={last} onKept={(nodeId) => {
            router.prefetch(`/read/${entry.book.plan.bookId}`);
            setKindled({ bookId: entry.book.plan.bookId, nodeId, fromPage: way.fromPage, caught: false });
            // The city is told first and the room is cleared away in the next frame, so neither holds up the light.
            (document.activeElement as HTMLElement | null)?.blur();
            requestAnimationFrame(() => goOut(cityPath(false)));
          }} />
        )}
      </Grounds>
      {open === null && <h1 className="unseen">{tell.palace}</h1>}
    </>
  );
}

function MyBook({ entry, way, straight, last, onKept }: { entry: PalaceEntry; way: Way; straight: boolean; last: string | null; onKept: (nodeId: string) => void }) {
  const { book } = entry;
  const { bookId } = book.plan;
  const [store] = useState(() => citadelOf(book.plan));
  const state = useSyncExternalStore(store.subscribe, store.get, store.getOnServer);
  const { rooms, friends, shared, trouble, waiting, safe, walk } = state;
  const scene = useMemo(() => unlit(state.scene), [state.scene]);
  const views = useMemo(() => viewsOf(book, scene, rooms, friends, shared?.tint), [book, scene, rooms, friends, shared]);
  const walked = useMemo(() => walk.flatMap((step) => views.find((v) => v.nodeId === step.nodeId) ?? []), [walk, views]);
  const now = useMemo(() => [{ ...entry, scene: state.scene, tint: shared?.tint ?? 0, due: walk.filter((step) => step.due).length }], [entry, state.scene, shared, walk]);
  const next = useMemo(() => nextStep(now, last), [now, last]);
  const notice = !safe ? tell.unsafe : trouble === "gone" ? tell.gone : trouble === "offline" && waiting ? tell.offline : null;
  return (
    <Inside
      book={book} scene={scene} rooms={views} walked={walked} way={way} straight={straight} notice={notice}
      foot={!next ? <Foot>{tell.again}</Foot> : <NextStep begun={now} next={next} last={last} here />} next={next?.does === "light" ? next.nodeId : null}
      onAnswer={store.recall}
      onKeep={(nodeId, room) => {
        const first = !Object.hasOwn(rooms, nodeId);
        const problem = store.fill(nodeId, room);
        // Saying the idea in their own words is the first time they recall it, so the lamp is lit until tomorrow.
        if (problem === null && first) { store.recall(nodeId, true); onKept(nodeId); }
        return problem;
      }}
      friends={{ people: friends.map(({ name, tint }) => ({ name, tint })), view: <Together book={book} store={store} state={state} onBack={() => goOut(bookPath(false, bookId))} /> }}
    />
  );
}

/** Nothing has been read yet. The whole city is there and sleeps, and one window waits for the first idea. */
function Beginning({ shelf, way }: { shelf: PalaceBook[]; way: Way }) {
  const router = useRouter();
  const books = useMemo(() => shelf.map((book) => ({ book, scene: sceneOf(book.plan, { passed: [], rooms: {}, lamps: {} }, 0, [], 0) })), [shelf]);
  const begin = (bookId: string) => router.push(`/read/${encodeURIComponent(bookId)}?start`);
  const first = books.find(({ book }) => book.plan.bookId === FIRST);
  return (
    <>
      <Grounds
        told books={books} open={null} way={way} onBegin={begin} next={first && { bookId: FIRST, nodeId: first.scene.towers[0].rooms[0].nodeId }}
        foot={<Foot does={<Link className="press" href={`/read/${FIRST}?start`}>{tell.begin}</Link>} quiet={<Link className="link" href={cityPath(true)}>{tell.seeOne}</Link>}>{tell.beginning}</Foot>}
      />
      <h1 className="unseen">{tell.palace}</h1>
    </>
  );
}
