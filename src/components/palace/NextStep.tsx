"use client";

import { useRouter } from "next/navigation";
import { shortTitle } from "@/components/citadel/Palace";
import { at } from "@/lib/citadel/rooms";
import type { PalaceEntry } from "@/lib/client/palace";
import { Foot } from "./Grounds";
import type { Next } from "./next";
import { bookPath, goIn, roomPath } from "./way";
import { tell } from "./words";

/** What comes next, and the one button that does it. said: what has just happened, instead of the count. here: the reader stands in this book, so it need not be named. */
export function NextStep({ begun, next, last, said = null, here = false }: { begun: PalaceEntry[]; next: Next; last: string | null; said?: string | null; here?: boolean }) {
  const router = useRouter();
  const { book, due } = begun.find((e) => e.book.plan.bookId === next.bookId)!;
  const lang = book.language === "hi-IN" ? "hi" : undefined;
  const go = () => {
    if (next.does === "walk") goIn(`${bookPath(false, next.bookId)}?walk`);
    else if (next.does === "light") goIn(roomPath(false, next.bookId, next.nodeId!));
    // A story is never opened further on than the reader has come.
    else router.push(next.bookId === last || book.plan.kind === "story" ? `/read/${encodeURIComponent(next.bookId)}?on` : `/read/${encodeURIComponent(next.bookId)}?at=${encodeURIComponent(next.nodeId!)}`);
  };
  const line = {
    walk: due > 0 ? tell.low(next.count) : tell.again,
    light: <>{tell.sayIt} <i lang={lang}>{next.nodeId !== null && at(titles(book.plan.towers), next.nodeId)}</i></>,
    read: here ? `${tell.goOn} ${tell.fromPage(next.page)}.` : <>{tell.goOnIn} <i lang={lang}>{shortTitle(book.title)}</i>, {tell.fromPage(next.page)}.</>,
  }[next.does];
  return (
    <Foot does={<button type="button" className="press" onClick={go}>{{ walk: tell.walk, light: tell.light, read: tell.readOn }[next.does]}</button>}>
      {said && <span>{said} </span>}<span>{line}</span>
    </Foot>
  );
}

const titles = (towers: PalaceEntry["book"]["plan"]["towers"]) => Object.fromEntries(towers.flatMap((t) => t.rooms.map((r) => [r.nodeId, r.title])));
