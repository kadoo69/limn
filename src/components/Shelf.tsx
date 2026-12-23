import Link from "next/link";
import type { BookGraph } from "@/lib/types";
import { twoLines } from "./FolioMap";
import { Volume } from "./Volume";
import weave from "./weave.webp";

/** The sample chapters as closed books, with a blank one for the reader's own chapter at the end. */
export function Shelf({ books }: { books: BookGraph[] }) {
  return (
    <ul className="shelf-books">
      {books.map((book) => (
        <li key={book.id}>
          <Link href={`/read/${book.id}`}>
            <Volume bookId={book.id} title={twoLines(book.title)} author={book.author ?? ""} lang={book.language} weave={weave.src} />
            <h3 className="unseen" lang={book.language}>{book.title}</h3>
            <p className="shelf-author" lang={book.language}>{book.author}</p>
            <p className="quiet">{[book.year, `${book.nodes.length} ideas`].filter(Boolean).join(", ")}</p>
          </Link>
        </li>
      ))}
      <li>
        <a href="#add">
          <Volume bookId={null} title={["Your", "chapter"]} author="" lang="en-IN" weave={weave.src} />
          <h3 className="shelf-author">Add your own</h3>
          <p className="quiet">A PDF, a photo or pasted text</p>
        </a>
      </li>
    </ul>
  );
}
