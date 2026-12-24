import { useMemo, type CSSProperties } from "react";
import { coverLines } from "@/lib/client/chapter";
import type { BookGraph } from "@/lib/types";
import { OwnCover } from "./add/OwnCover";
import { clothOf } from "./Cover";

/** The one book, shut. It is the same object on every screen, and pages open out of it. */
export function ClosedBook({ book, named = false }: { book: BookGraph; named?: boolean }) {
  const { cloth, deep, line } = clothOf(book.id);
  const own = named && book.sourceType !== "sample";
  // An added chapter keeps the cover it was given on the shelf.
  const rows = useMemo(() => (own ? coverLines(book.pages) : []), [own, book]);
  return (
    <span className="closed-book" data-book data-named={named} data-own={own} aria-hidden="true" style={{ "--cloth": cloth, "--cloth-deep": deep, "--cloth-line": line } as CSSProperties}>
      {own && <OwnCover title={book.title} lang={book.language} rows={rows} />}
      {named && !own && <><b lang={book.language}>{book.title}</b>{book.author && <small lang={book.language}>{book.author}</small>}</>}
    </span>
  );
}
