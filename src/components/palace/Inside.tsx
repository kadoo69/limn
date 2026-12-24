"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Citadel } from "@/components/citadel/Citadel";
import { OBJECTS } from "@/components/citadel/objects";
import { Room, type RoomView } from "@/components/citadel/Room";
import { Walk } from "@/components/citadel/Walk";
import { say } from "@/components/citadel/words";
import type { PalaceBook } from "@/lib/citadel/book";
import { at } from "@/lib/citadel/rooms";
import type { Room as Kept, SceneCitadel } from "@/lib/citadel/types";
import { langOfText } from "@/lib/client/levels";
import { Furnish } from "./Furnish";
import s from "./palace.module.css";
import { withRoom } from "./views";
import { bookPath, cityPath, goIn, goOut, roomPath, type Way } from "./way";
import { tell } from "./words";

interface Props {
  book: PalaceBook;
  scene: SceneCitadel;
  rooms: RoomView[];
  way: Way;
  straight: boolean;
  notice?: string | null;
  onAnswer: (nodeId: string, had: boolean) => void;
  /** Answers with what is wrong, in words for the reader. Without it nothing here can be changed. */
  onKeep?: (nodeId: string, room: Kept) => string | null;
  friends?: { label: string; view: ReactNode };
}

/** One book of the palace: the whole place, a room in it, the walk through it, or the friends in it. */
export function Inside({ book, scene, rooms, way, straight, notice, onAnswer, onKeep, friends }: Props) {
  const router = useRouter();
  const { bookId } = book.plan;
  const home = bookPath(way.example, bookId);
  const [turned, setTurned] = useState<string | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  /** What was begun in a room and not kept yet, so that stepping back loses no words. */
  const [begun, setBegun] = useState<Record<string, Kept>>({});
  const root = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);

  const walked = rooms.filter((r) => r.mine);
  const walking = way.view === "walk" && walked.length > 0;
  const withFriends = way.view === "friends" && friends !== undefined;
  const open = new Set(scene.towers.flatMap((t) => t.rooms.filter((r) => r.open).map((r) => r.nodeId)));
  const room = way.view === null ? rooms.find((r) => r.nodeId === way.room && open.has(r.nodeId) && (r.mine || onKeep)) : undefined;
  const chosen = room?.nodeId ?? null;
  const filling = room !== undefined && (!room.mine || changing === chosen);
  const over = turned === chosen && chosen !== null && !filling;

  const stepBack = () => { setTurned(null); setChanging(null); goOut(home); };
  const toPage = (nodeId: string) => router.push(`/read/${bookId}?at=${encodeURIComponent(nodeId)}`);

  useEffect(() => {
    if (walking) return; // The walk minds its own keys.
    const leave = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing || root.current?.closest("[inert]")) return;
      if (chosen || withFriends) { setTurned(null); setChanging(null); goOut(home); } else goOut(cityPath(way.example));
    };
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, [walking, chosen, withFriends, home, way.example]);

  // The next thing to do is under the finger, and stepping back leads to the window the reader came from.
  useEffect(() => {
    const before = last.current;
    last.current = chosen;
    if (chosen) { if (!filling) foot.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true }); return; }
    if (before) root.current?.querySelector<HTMLElement>(`[data-room="${CSS.escape(before)}"]`)?.focus({ preventScroll: true });
    else if (!straight && document.activeElement === document.body) root.current?.querySelector<HTMLElement>("nav button")?.focus({ preventScroll: true });
  }, [chosen, filling, over, straight]);

  if (walking) {
    return <div ref={root} className={s.inside}><Walk citadel={scene} rooms={walked} onAnswer={onAnswer} onPage={toPage} onLeave={() => goOut(home)} bare /></div>;
  }

  const draft: Kept | null = room && filling
    ? at(begun, room.nodeId) ?? { object: room.mine?.object ?? at(book.ideas, room.nodeId)?.object ?? OBJECTS[rooms.indexOf(room) % OBJECTS.length].id, words: room.mine?.words ?? "" }
    : null;
  const shown = draft && room ? withRoom(scene, room.nodeId, (r) => ({ ...r, object: draft.object })) : scene;

  return (
    <div ref={root} className={s.inside}>
      {!room && !withFriends && (
        <>
          <nav className={s.left}><button type="button" className="link" onClick={() => goOut(cityPath(way.example))}>{say.all}</button></nav>
          <nav className={s.right}>
            <Link className="link" href={`/read/${bookId}`}>{tell.readOn}</Link>
            {friends && <button type="button" className="link" onClick={() => goIn(`${home}?friends`)}>{friends.label}</button>}
            {walked.length > 0 && <button type="button" className="link" onClick={() => goIn(`${home}?walk`)}>{tell.walk}</button>}
          </nav>
        </>
      )}
      <Citadel citadel={shown} chosen={chosen} taken={over} hush={withFriends} onRoom={(nodeId) => goIn(roomPath(way.example, bookId, nodeId))} bare>
        {room && (
          <Room
            key={room.nodeId} bookId={bookId} room={filling ? { ...room, mine: null } : room} turned={over} onTurn={() => setTurned(chosen)} onPage={toPage}
            foot={(
              <div ref={foot} className={s.ways}>
                {!filling && <button type="button" className="press" onClick={() => setTurned(over ? null : chosen)}>{over ? say.turnBack : say.turnOver}</button>}
                {over && onKeep && <button type="button" className="link" onClick={() => setChanging(chosen)}>{tell.change}</button>}
                {filling && <button type="button" className="link" onClick={() => toPage(room.nodeId)}>{say.page(room.page)}</button>}
                <button type="button" className="link" onClick={stepBack}>{say.stepBack}</button>
              </div>
            )}
          >
            {draft && (
              <Furnish
                suggested={at(book.ideas, room.nodeId)?.object} language={book.language} draft={draft} onDraft={(next) => setBegun({ ...begun, [room.nodeId]: next })}
                onKeep={() => {
                  const problem = onKeep?.(room.nodeId, draft) ?? null;
                  if (problem === null) { setChanging(null); setTurned(null); setBegun(Object.fromEntries(Object.entries(begun).filter(([id]) => id !== room.nodeId))); }
                  return problem;
                }}
              />
            )}
          </Room>
        )}
        {withFriends && friends.view}
      </Citadel>
      {!room && !withFriends && <h1 className={s.title} lang={langOfText(book.title, "en-IN")}>{book.title}{book.author && <i>{book.author}</i>}</h1>}
      {!room && !withFriends && notice && <p className={s.notice} role="status">{notice}</p>}
    </div>
  );
}
