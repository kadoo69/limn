import { rowOf } from "@/lib/client/pageLayout";
import { firstLineOf } from "@/lib/client/reader";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph, ConceptNode } from "@/lib/types";

/** What the book says about one point. A table row keeps its headings, so each value still means something. */
export function BookLine({ book, node }: { book: BookGraph; node: ConceptNode }) {
  const row = rowOf(book, node);
  if (!row) return <span className="book-line" lang={book.language}>{typeset(firstLineOf(node))}</span>;
  return (
    <span className="book-line" lang={book.language} data-row>
      {row.name && <strong>{typeset(row.name)}</strong>}
      {row.values.map(({ head, text }) => <span key={head + text}>{head && <small>{typeset(head)}</small>} {typeset(text)}</span>)}
    </span>
  );
}
