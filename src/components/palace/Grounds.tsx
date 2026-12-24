"use client";

import { useMemo, useState, type ReactNode } from "react";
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

/** The whole city, and in it the one book the reader has gone in to. Both are one picture. */
export function Grounds({ books, open, example, children }: Props) {
  const [straight, setStraight] = useState(open !== null);
  if (open === null && straight) setStraight(false);
  const drawn = useMemo(() => books.map(({ book, scene }) => ({ citadel: scene, title: book.title, author: book.author })), [books]);
  const print = useMemo(() => printFrom(books), [books]);
  return (
    <>
      <div className={s.city}><Palace books={drawn} open={open} onOpen={(bookId) => goIn(bookPath(example, bookId))} print={print}>{open !== null && children(straight)}</Palace></div>
      {open === null && <div className={s.home}><Wordmark /></div>}
    </>
  );
}
