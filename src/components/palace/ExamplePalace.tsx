"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { PalaceBook } from "@/lib/citadel/book";
import { exampleBook } from "./example";
import { Grounds } from "./Grounds";
import { Inside } from "./Inside";
import s from "./palace.module.css";
import { viewsOf } from "./views";
import { cityPath, type Way } from "./way";
import { tell } from "./words";

/** A finished palace with made-up memories. The line above it is there on every screen of it. */
export function ExamplePalace({ shelf, way }: { shelf: PalaceBook[]; way: Way }) {
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const books = useMemo(() => shelf.map((book, i) => exampleBook(book, i, answered)), [shelf, answered]);
  const here = books.find(({ book }) => book.plan.bookId === way.bookId);
  const rooms = useMemo(() => (here ? viewsOf(here.book, here.scene, here.mine, here.friends) : []), [here]);
  return (
    <div className={s.example}>
      <p><span>{tell.example}</span> <Link className="link" href={cityPath(false)}>{tell.exampleOut}</Link></p>
      <div>
        <Grounds books={books} open={here ? way.bookId : null} example>
          {(straight) => here && <Inside key={way.bookId} book={here.book} scene={here.scene} rooms={rooms} way={way} straight={straight} onAnswer={(nodeId, had) => setAnswered({ ...answered, [nodeId]: had })} />}
        </Grounds>
        {!here && <h1 className="unseen">{tell.example}</h1>}
      </div>
    </div>
  );
}
