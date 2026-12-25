"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Citadel } from "@/components/citadel/Citadel";
import { OBJECTS } from "@/components/citadel/objects";
import { LanternMark } from "@/components/citadel/lanterns";
import { Room, type RoomView } from "@/components/citadel/Room";
import { Walk } from "@/components/citadel/Walk";
import { say } from "@/components/citadel/words";
import type { PalaceBook } from "@/lib/citadel/book";
import { at } from "@/lib/citadel/rooms";
import type { Room as Kept, SceneCitadel } from "@/lib/citadel/types";
import { langOfText } from "@/lib/client/levels";
import { Furnish } from "./Furnish";
import { Foot } from "./Grounds";
import s from "./palace.module.css";
import { withRoom } from "./views";
import { bookPath, cityPath, goBack, goIn, goOut, roomPath, type Way as Where } from "./way";
import { tell } from "./words";

interface Props {
  book: PalaceBook;
  scene: SceneCitadel;
  rooms: RoomView[];
  /** The rooms one walk passes, in order. */
  walked: RoomView[];
  way: Where;
  straight: boolean;
  notice?: string | null;
  onAnswer: (nodeId: string, had: boolean) => void;
  /** Answers with what is wrong, in words for the reader. Without it nothing here can be changed. */
  onKeep?: (nodeId: string, room: Kept) => string | null;
  friends?: { people: { name: string; tint: number }[]; view: ReactNode };
  /** The next step in this book, and the window it leads to. */
  foot?: ReactNode;
  next?: string | null;
}

/** One book of the palace: the whole place, a room in it, the walk through it, or the friends in it. */
export function Inside({ book, scene, rooms, walked, way, straight, notice, onAnswer, onKeep, friends, foot: step, next }: Props) {
  const router = useRouter();
  const { bookId } = book.plan;
  const home = bookPath(way.example, bookId);
  const [turned, setTurned] = useState<string | null>(null);
  /** A dark window was pressed, so the line at the foot says when it opens. */
  const [shut, setShut] = useState<string | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  /** What was begun in a room and not kept yet, so that stepping back loses no words. */
  const [begun, setBegun] = useState<Record<string, Kept>>({});
  const root = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);

  const walking = way.view === "walk" && walked.length > 0;
  const withFriends = way.view === "friends" && friends !== undefined;
  const open = new Set(scene.towers.flatMap((t) => t.rooms.filter((r) => r.open).map((r) => r.nodeId)));
  // Nothing is kept in the windows of a story. They lead to the page.
  const story = book.plan.kind === "story";
  const room = way.view === null && !story ? rooms.find((r) => r.nodeId === way.room && open.has(r.nodeId) && (r.mine || onKeep)) : undefined;
  const chosen = room?.nodeId ?? null;
  const filling = room !== undefined && (!room.mine || changing === chosen);
  const over = turned === chosen && chosen !== null && !filling;

  /** Back is always the place the reader came from. */
  const stepBack = () => { setTurned(null); setChanging(null); if (way.fromPage) history.back(); else goBack(home); };
  const readOn = () => router.push(`/read/${encodeURIComponent(bookId)}?on`);
  const toPage = (nodeId: string) => router.push(`/read/${bookId}?at=${encodeURIComponent(nodeId)}`);

  const stepBackNow = useRef(stepBack);
  useEffect(() => { stepBackNow.current = stepBack; });
  useEffect(() => {
    if (walking) return; // The walk minds its own keys.
    const leave = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing || root.current?.closest("[inert]")) return;
      if (chosen || withFriends) stepBackNow.current(); else goOut(cityPath(way.example));
    };
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, [walking, chosen, withFriends, way.example]);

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

  const dark = shut === null || !onKeep ? undefined : rooms.find((r) => r.nodeId === shut && !open.has(r.nodeId));
  const draft: Kept | null = room && filling
    ? at(begun, room.nodeId) ?? { object: room.mine?.object ?? at(book.ideas, room.nodeId)?.object ?? OBJECTS[rooms.indexOf(room) % OBJECTS.length].id, words: room.mine?.words ?? "" }
    : null;
  const shown = draft && room ? withRoom(scene, room.nodeId, (r) => ({ ...r, object: draft.object })) : scene;

  return (
    <div ref={root} className={s.inside}>
      {!room && !withFriends && (
        <>
          <div className={s.left}>
            <nav><button type="button" className={`link ${s.backward}`} onClick={() => goOut(cityPath(way.example))}>{say.all}</button></nav>
            <h1 lang={langOfText(book.title, "en-IN")}>{book.title}</h1>
            {book.author && <p>{book.author}</p>}
            {notice && <p className={s.notice} role="status">{notice}</p>}
          </div>
          <nav className={s.right}>
            {walked.length > 0 && <Way tour="walk" does={tell.walk} how={tell.walkHow} onGo={() => goIn(`${home}?walk`)} />}
            {friends && (
              <Way tour="friends" does={tell.readTogether} how={friends.people.length ? tell.withNames(friends.people.map((f) => f.name)) : tell.togetherHow} onGo={() => goIn(`${home}?friends`)}>
                {friends.people.length > 0 && friends.people.map(({ name, tint }) => <span key={tint}><LanternMark tint={tint} />{name}</span>)}
              </Way>
            )}
            {/* A story's next step is always to read on, and the line at the foot has that already. */}
            {(!story || way.example) && <Way tour="pages" does={tell.readOn} how={tell.readOnHow(story ? null : rooms.find((r) => !open.has(r.nodeId))?.page ?? null)} href={`/read/${bookId}`} />}
          </nav>
        </>
      )}
      <Citadel citadel={shown} chosen={chosen} taken={over} hush={withFriends} bare next={shut ? null : next} onShut={setShut}
        promise={(nodeId) => { const it = rooms.find((r) => r.nodeId === nodeId); if (story) return open.has(nodeId) ? tell.readPage(it?.page ?? null) : tell.notRead; return !open.has(nodeId) ? tell.opensAt(it?.page ?? null) : it?.mine || !onKeep ? tell.look : tell.light; }}
        onRoom={(nodeId) => (story ? toPage(nodeId) : goIn(roomPath(way.example, bookId, nodeId)))}
      >
        {room && (
          <Room
            key={room.nodeId} bookId={bookId} room={filling ? { ...room, mine: null } : room} turned={over} onTurn={() => setTurned(chosen)} onPage={toPage}
            foot={(
              <div ref={foot} className={s.ways}>
                {!filling && <button type="button" className="press" onClick={() => setTurned(over ? null : chosen)}>{over ? say.turnBack : say.turnOver}</button>}
                {over && onKeep && <button type="button" className="link" onClick={() => setChanging(chosen)}>{tell.change}</button>}
                {filling && !way.fromPage && <button type="button" className="link" onClick={() => toPage(room.nodeId)}>{say.page(room.page)}</button>}
                <button type="button" className="link" onClick={stepBack}>{way.fromPage ? tell.backToPage : say.stepBack}</button>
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
      {!room && !withFriends && (dark && story
        ? <Foot does={<button type="button" className="press" onClick={readOn}>{tell.readOn}</button>}>{tell.notRead}</Foot>
        : dark
        ? <Foot does={<button type="button" className="press" onClick={() => toPage(dark.nodeId)}>{tell.readPage(dark.page)}</button>}><i lang={langOfText(dark.title, "en-IN")}>{dark.title}</i>. {tell.opensAt(dark.page)}</Foot>
        : step)}
    </div>
  );
}

/** One thing that can be done here, and half a line about it. */
function Way({ tour, does, how, onGo, href, children }: { /** Its name for the look around. */ tour: string; does: string; how: string; onGo?: () => void; href?: string; children?: ReactNode }) {
  return (
    <div>
      {href ? <Link className="link" data-tour={tour} href={href}>{does}</Link> : <button type="button" className="link" data-tour={tour} onClick={onGo}>{does}</button>}
      {children && <p className={s.people}>{children}</p>}
      <p>{how}</p>
    </div>
  );
}
