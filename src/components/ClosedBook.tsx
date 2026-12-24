import type { CSSProperties } from "react";
import type { BookGraph } from "@/lib/types";
import { clothOf } from "./Cover";

/** The one book, shut. It is the same object on every screen, and pages open out of it. */
export function ClosedBook({ book, named = false }: { book: BookGraph; named?: boolean }) {
  const { cloth, deep, line } = clothOf(book.id);
  return (
    <span className="closed-book" data-book data-named={named} aria-hidden="true" style={{ "--cloth": cloth, "--cloth-deep": deep, "--cloth-line": line } as CSSProperties}>
      {named && <><b lang={book.language}>{book.title}</b>{book.author && <small lang={book.language}>{book.author}</small>}</>}
    </span>
  );
}
