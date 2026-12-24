"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type CSSProperties } from "react";
import type { BookGraph } from "@/lib/types";
import { clothOf } from "../Cover";
import s from "./Home.module.css";
import { findUnfinished, type Unfinished } from "./progress";

const never = () => () => {};

/** The book someone left open, one tap away, in the same place on every visit. */
export function CarryOn({ outlines }: { outlines: BookGraph[] }) {
  const [look] = useState(() => {
    let found: Unfinished | null | undefined;
    return () => (found === undefined ? (found = findUnfinished(outlines)) : found);
  });
  const unfinished = useSyncExternalStore(never, look, () => null);
  if (!unfinished) return null;
  const { book, begun } = unfinished;
  const { cloth, deep } = clothOf(book.id);
  return (
    <Link className={s.carry} href={`/read/${book.id}`} style={{ "--cloth": cloth, "--deep": deep } as CSSProperties}>
      <i aria-hidden="true" />
      <span><b>{begun ? "Carry on" : "Start reading"}</b> <span lang={book.language}>{book.title}</span></span>
    </Link>
  );
}
