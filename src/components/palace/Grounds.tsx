"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Palace } from "@/components/citadel/Palace";
import { Wordmark } from "@/components/Wordmark";
import type { PalaceBook } from "@/lib/citadel/book";
import type { SceneCitadel } from "@/lib/citadel/types";
import s from "./palace.module.css";
import { printFrom } from "./views";
import { bookPath, goIn } from "./way";

interface Props {
  books: { book: PalaceBook; scene: SceneCitadel }[];
  open: string | null;
  example: boolean;
  /** The open book in full. straight: the address led to it, and the reader has not seen the city yet. */
  children: (straight: boolean) => ReactNode;
}

/** The city waits this long behind a book that was opened by its address, so that the book is there first. */
const CITY_AFTER_MS = 900;

/** The whole city, and before it the one book the reader has gone in to. */
export function Grounds({ books, open, example, children }: Props) {
  const [straight, setStraight] = useState(open !== null);
  const [built, setBuilt] = useState(open === null);
  const [arrived, setArrived] = useState(false);
  if (open === null && straight) setStraight(false);
  if (open === null && !built) setBuilt(true);
  useEffect(() => {
    if (built) return;
    const later = setTimeout(() => setBuilt(true), CITY_AFTER_MS);
    return () => clearTimeout(later);
  }, [built]);
  const drawn = useMemo(() => books.map(({ book, scene }) => ({ citadel: scene, title: book.title, author: book.author })), [books]);
  const print = useMemo(() => printFrom(books), [books]);
  return (
    <>
      <div className={s.city} data-unseen={straight && !arrived}>
        {built && <Palace books={drawn} open={open} onOpen={(bookId) => goIn(bookPath(example, bookId))} print={print}><Arrived tell={setArrived} /></Palace>}
      </div>
      {open !== null && (straight || arrived) && <div className={s.near}>{children(straight)}</div>}
      {open === null && <div className={s.home}><Wordmark /></div>}
    </>
  );
}

/** The city shows what is given to it once the flight to a book is over. This says when. */
function Arrived({ tell }: { tell: (arrived: boolean) => void }) {
  useEffect(() => {
    tell(true);
    return () => tell(false);
  }, [tell]);
  return null;
}
