"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Citadel } from "@/components/citadel/Citadel";
import { OBJECTS, PaperObject } from "@/components/citadel/objects";
import { Palace } from "@/components/citadel/Palace";
import { Room } from "@/components/citadel/Room";
import { Walk } from "@/components/citadel/Walk";
import { say } from "@/components/citadel/words";
import tones from "@/components/citadel/Building.module.css";
import { madeCitadel, madeRooms, type Book, type Fill } from "./made";
import s from "./preview.module.css";

/** Chosen in the address: ?view=citadel, walk, palace or objects, &book=, &fill=none, half or all, &people=1 to 4. With &added the book gets the plain building of a chapter the reader brought. */
export function Preview({ books }: { books: Book[] }) {
  const query = useSearchParams();
  const book = books.find((b) => b.id.startsWith(query.get("book") ?? "adam")) ?? books[0];
  const view = query.get("view") ?? "citadel";
  if (view === "objects") return <Objects />;
  if (view === "palace") return <main className={s.page}><Whole books={books.slice(0, Number(query.get("count") ?? books.length))} people={Number(query.get("people") ?? 1)} /></main>;
  return <main className={s.page}><One key={book.id} book={book} fill={(query.get("fill") ?? "half") as Fill} people={Number(query.get("people") ?? 1)} starts={view === "walk"} /></main>;
}

/** The books as if they had been read over some months, with memories in most of them. */
function Whole({ books, people }: { books: Book[]; people: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const [scenes] = useState(() => books.map((book, i) => ({ title: book.title, author: book.author, citadel: madeCitadel(book, i % 3 === 1 ? "half" : "all", people) })));
  const at = books.findIndex((b) => b.id === open);
  return (
    <Palace books={scenes} open={open} onOpen={setOpen}>
      {at >= 0 && <><One key={books[at].id} book={books[at]} fill={at % 3 === 1 ? "half" : "all"} people={people} starts={false} bare /><button type="button" className={`link ${s.back}`} onClick={() => setOpen(null)}>{say.all}</button></>}
    </Palace>
  );
}

function One({ book, fill, people, starts, bare }: { book: Book; fill: Fill; people: number; starts: boolean; bare?: boolean }) {
  const [walking, setWalking] = useState(starts);
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const [chosen, setChosen] = useState<string | null>(null);
  const [turned, setTurned] = useState(false);
  const added = useSearchParams().has("added");
  const scene = useMemo(() => ({ ...madeCitadel(book, fill, people, answered), ...(added && { bookId: "added" }) }), [book, fill, people, answered, added]);
  const rooms = useMemo(() => madeRooms(book, scene), [book, scene]);
  const room = rooms.find((r) => r.nodeId === chosen);
  if (walking) return <Walk citadel={scene} rooms={rooms.filter((r) => r.mine)} onAnswer={(id, had) => setAnswered({ ...answered, [id]: had })} onPage={() => {}} onLeave={() => setWalking(false)} bare={bare} />;
  return (
    <Citadel citadel={scene} chosen={chosen} taken={turned} onRoom={setChosen} bare={bare}>
      {room && (
        <Room
          key={room.nodeId} bookId={book.id} room={room} turned={turned} onTurn={() => setTurned(true)} onPage={() => {}}
          foot={<div className={s.ways}>{room.mine && <button type="button" className="press" onClick={() => setTurned(!turned)}>{turned ? say.turnBack : say.turnOver}</button>}<button type="button" className="link" onClick={() => { setTurned(false); setChosen(null); }}>{say.stepBack}</button></div>}
        />
      )}
    </Citadel>
  );
}

function Objects() {
  return (
    <main className={`${s.sheet} ${tones.tones}`} data-lamplit>
      <ul className={s.small}>{OBJECTS.map((o) => <li key={o.id}><PaperObject id={o.id} /></li>)}</ul>
      <ul className={s.large}>{OBJECTS.map((o) => <li key={o.id}><PaperObject id={o.id} /><p>{o.name}</p></li>)}</ul>
    </main>
  );
}
