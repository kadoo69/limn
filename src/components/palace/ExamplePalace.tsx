"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { PalaceBook } from "@/lib/citadel/book";
import { walkOf } from "@/lib/citadel/rooms";
import type { SceneCitadel } from "@/lib/citadel/types";
import { exampleBook } from "./example";
import { Foot, Grounds } from "./Grounds";
import { Inside } from "./Inside";
import s from "./palace.module.css";
import { viewsOf } from "./views";
import { cityPath, type Way } from "./way";
import { tell } from "./words";

/** A finished palace with made-up memories. The line that says so is there on every screen of it. */
export function ExamplePalace({ shelf, way }: { shelf: PalaceBook[]; way: Way }) {
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const books = useMemo(() => shelf.map((book, i) => exampleBook(book, i, answered)), [shelf, answered]);
  const here = books.find(({ book }) => book.plan.bookId === way.bookId);
  const rooms = useMemo(() => (here ? viewsOf(here.book, here.scene, here.mine, here.friends) : []), [here]);
  const walked = useMemo(() => (here ? walkOf(here.book.plan, { passed: [], rooms: here.mine, lamps: {} }, 0).flatMap((step) => rooms.find((r) => r.nodeId === step.nodeId) ?? []) : []), [here, rooms]);
  const photographed = useMemo(() => (way.picture ? books.map((b) => ({ ...b, scene: only(b.scene, way.picture!) })) : books), [books, way.picture]);
  const own = <Link className="press" href={cityPath(false)}>{tell.exampleOut}</Link>;
  return (
    <>
      <Grounds told books={photographed} open={here ? way.bookId : null} way={way} foot={<Foot does={own}>{tell.example}</Foot>}>
        {(straight) => here && <Inside key={way.bookId} book={here.book} scene={here.scene} rooms={rooms} walked={walked} way={way} straight={straight} foot={<Foot does={own}>{tell.example}</Foot>} onAnswer={(nodeId, had) => setAnswered({ ...answered, [nodeId]: had })} />}
      </Grounds>
      {here && (way.room !== null || way.view !== null) && <p className={s.example}>{tell.example}</p>}
      {!here && <h1 className="unseen">{tell.example}</h1>}
    </>
  );
}

/** The same city with only these windows lit, and nobody's lamp beside them. */
const only = (scene: SceneCitadel, lit: string[]): SceneCitadel =>
  ({ ...scene, towers: scene.towers.map((t) => ({ ...t, rooms: t.rooms.map((r) => ({ ...r, read: undefined, lamps: [{ tint: 0, lit: lit.includes(r.nodeId) ? "bright" as const : "out" as const }] })) })) });
