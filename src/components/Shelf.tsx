import Link from "next/link";
import type { CSSProperties } from "react";
import type { BookGraph } from "@/lib/types";
import { twoLines } from "./Cover";
import { bindingOf, PLAIN, shelved } from "./home/bindings";
import s from "./Shelf.module.css";
import { Volume } from "./Volume";
import weave from "./weave.webp";

/** An unhurried adult pace for printed prose. */
const WORDS_A_MINUTE = 240;
const minutes = (book: BookGraph) => Math.max(1, Math.round(book.pages.reduce((sum, p) => sum + p.text.split(/\s+/).length, 0) / WORDS_A_MINUTE));
/** From here the books stand closer, in rows of seven. */
const MANY = 5;

/** Every sample on its shelf, however many there are, with an unprinted book at the end for the reader's own. */
export function Shelf({ books }: { books: BookGraph[] }) {
  return (
    <ul className={s.shelf} data-many={books.length > MANY}>
      {shelved(books).map((book) => {
        const { wide, ...binding } = bindingOf(book.id);
        return (
          <li key={book.id} style={{ "--wide": wide } as CSSProperties}>
            <Link href={`/read/${book.id}`}>
              <span className={s.stand}><Volume {...binding} bookId={book.id} title={twoLines(book.title)} author={book.author ?? ""} lang={book.language} weave={weave.src} /></span>
              <span className={s.caption}>
                <strong lang={book.language}>{book.title}</strong>
                <span><span lang={book.language}>{book.author}</span>{book.year && `, ${book.year}`}</span>
                <span>About {minutes(book)} {minutes(book) === 1 ? "minute" : "minutes"}</span>
              </span>
            </Link>
          </li>
        );
      })}
      <li style={{ "--wide": PLAIN.wide } as CSSProperties}>
        <a href="#add">
          <span className={s.stand}><Volume tall={PLAIN.tall} thick={PLAIN.thick} bookId={null} title={["Your", "chapter"]} author="" lang="en-IN" weave={weave.src} /></span>
          <span className={s.caption}><strong>Your own chapter</strong><span>A PDF, a photo or pasted text</span></span>
        </a>
      </li>
    </ul>
  );
}
