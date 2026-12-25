"use client";

import { useRouter } from "next/navigation";
import { shortTitle } from "@/components/citadel/Palace";
import { at } from "@/lib/citadel/rooms";
import type { PalaceEntry } from "@/lib/client/palace";
import { Foot } from "./Grounds";
import { countLit, surname, type Next } from "./next";
import { bookPath, goIn, roomPath } from "./way";
import { tell } from "./words";

/** How much is lit, what comes next, and the one button that does it. said: what has just happened, instead of the count. here: the reader stands in this book, so it need not be named. */
export function NextStep({ begun, next, last, said = null, here = false }: { begun: PalaceEntry[]; next: Next; last: string | null; said?: string | null; here?: boolean }) {
  const router = useRouter();
  const { lit, all } = countLit(begun);
  const { book } = begun.find((e) => e.book.plan.bookId === next.bookId)!;
  const idea = next.nodeId === null ? undefined : at(titles(book.plan.towers), next.nodeId);
  const whose = here ? "" : `${surname(book.author) || shortTitle(book.title)}, `;
  const go = () => {
    if (next.does === "walk") goIn(`${bookPath(false, next.bookId)}?walk`);
    else if (next.does === "light") goIn(roomPath(false, next.bookId, next.nodeId!));
    else router.push(next.bookId === last ? `/read/${encodeURIComponent(next.bookId)}?on` : `/read/${encodeURIComponent(next.bookId)}?at=${encodeURIComponent(next.nodeId!)}`);
  };
  const done = next.does === "walk" && next.count === lit && lit === all;
  return (
    <Foot does={<button type="button" className="press" onClick={go}>{{ walk: tell.walk, light: tell.light, read: tell.readOn }[next.does]}</button>}>
      <span>{said ?? `${tell.lit(lit, all)}.`}</span> {done ? null : <span>{tell.next} {whose}{next.does === "light" ? <i lang={book.language === "hi-IN" ? "hi" : undefined}>{idea}</i> : next.does === "walk" ? tell.low(next.count) : tell.fromPage(next.page)}</span>}
    </Foot>
  );
}

const titles = (towers: PalaceEntry["book"]["plan"]["towers"]) => Object.fromEntries(towers.flatMap((t) => t.rooms.map((r) => [r.nodeId, r.title])));
