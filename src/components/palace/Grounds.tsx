"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Palace, type Kindling } from "@/components/citadel/Palace";
import { SiteNav } from "@/components/SiteNav";
import { Wordmark } from "@/components/Wordmark";
import type { PalaceBook } from "@/lib/citadel/book";
import type { SceneCitadel } from "@/lib/citadel/types";
import s from "./palace.module.css";
import { About } from "./About";
import { printFrom } from "./views";
import { bookPath, goIn, type Way } from "./way";

interface Props {
  books: { book: PalaceBook; scene: SceneCitadel; tint?: number }[];
  open: string | null;
  way: Way;
  /** The window to go to next. */
  next?: { bookId: string; nodeId: string | null } | null;
  kindled?: Kindling | null;
  onKindled?: () => void;
  /** Nothing has been read yet: the houses sleep, and pressing one does this. */
  onBegin?: (bookId: string) => void;
  /** What the reader can do in the city. */
  foot: ReactNode;
  /** The words that say what this place is are out from the start. */
  told: boolean;
  /** The open book in full. straight: the address led to it, and the reader has not seen the city yet. */
  children?: (straight: boolean) => ReactNode;
}

/** The whole city, and in it the one book the reader has gone in to. Both are one picture. */
export function Grounds({ books, open, way, next, kindled, onKindled, onBegin, foot, told, children }: Props) {
  const [straight, setStraight] = useState(open !== null);
  if (open === null && straight) setStraight(false);
  const drawn = useMemo(() => books.map(({ book, scene, tint }) => ({ citadel: scene, title: book.title, author: book.author, tint })), [books]);
  const print = useMemo(() => printFrom(books), [books]);
  // Before one window, and on a walk, there is nothing but the window.
  const alone = way.room !== null || way.view !== null;
  return (
    <>
      <div className={s.city}>
        <Palace books={drawn} open={open} print={print} next={next} kindled={kindled} onKindled={onKindled} asleep={onBegin !== undefined} told={told && !way.picture} plain={way.picture !== null} onOpen={onBegin ?? ((bookId) => goIn(bookPath(way.example, bookId)))}>
          {open !== null && children?.(straight)}
        </Palace>
      </div>
      {!way.picture && !(open !== null && alone) && <header className={s.head}><Wordmark /><SiteNav here="palace" /></header>}
      {!way.picture && <About told={told} away={open !== null || Boolean(kindled)} />}
      {!way.picture && open === null && foot}
    </>
  );
}

/** One short line, and the one thing to press. Everything in the palace that asks for something says it here. */
export function Foot({ children, does, quiet }: { children: ReactNode; does?: ReactNode; quiet?: ReactNode }) {
  return <footer className={s.foot}><p role="status">{children}</p>{(does || quiet) && <div className={s.does} data-tour="next">{does}{quiet}</div>}</footer>;
}
