import Link from "next/link";
import type { CSSProperties } from "react";
import type { BookGraph } from "@/lib/types";
import { twoLines } from "./Cover";
import { bindingOf, PLAIN, shelved } from "./home/bindings";
import s from "./Shelf.module.css";
import { Stand } from "./Stand";
import { Volume } from "./Volume";
import weave from "./weave.webp";

/** An unhurried adult pace for printed prose. */
const WORDS_A_MINUTE = 240;
const wordsIn = (book: BookGraph) => book.pages.reduce((sum, p) => sum + p.text.split(/\s+/).length, 0);
const minutes = (words: number) => Math.max(1, Math.round(words / WORDS_A_MINUTE));
/** A longer chapter is a thicker book. */
const thickness = (words: number) => Math.min(34, Math.max(18, 18 + (words - 2500) / 100));

/** Every sample, spine out, with an unprinted book at the end for the reader's own. */
export function Shelf({ books }: { books: BookGraph[] }) {
  const row = shelved(books);
  const middle = row.length / 2;
  // Seen from the middle of the row, each book shows a little of the side that faces you, and the nearer one stands in front.
  const seat = (i: number) => ({ "--rest": `${(90 + ((i - middle) / middle) * 3).toFixed(2)}deg`, "--near": Math.round(middle - Math.abs(i - middle)) }) as CSSProperties;
  return (
    <ul className={s.shelf}>
      {row.map((book, i) => {
        const { tall, back = book.title, by = book.author?.split(" ").at(-1) ?? "" } = bindingOf(book.id);
        const words = wordsIn(book);
        return (
          <Stand key={book.id} bookId={book.id} style={seat(i)}>
            <Link href={`/read/${book.id}`}>
              <Volume tall={tall} thick={thickness(words)} back={back} by={by} bookId={book.id} title={twoLines(book.title)} author={book.author ?? ""} lang={book.language} weave={weave.src} />
              <span className={s.caption}>
                <strong lang={book.language}>{book.title}</strong>{" "}
                <span><span lang={book.language}>{book.author}</span>{book.year && `, ${book.year}`}. About {minutes(words)} {minutes(words) === 1 ? "minute" : "minutes"}.</span>
              </span>
            </Link>
          </Stand>
        );
      })}
      <li style={seat(row.length)}>
        <a href="#add">
          <Volume tall={PLAIN.tall} thick={20} back="Your own chapter" by="" bookId={null} title={["Your", "chapter"]} author="" lang="en-IN" weave={weave.src} />
          <span className={s.caption}><strong>Your own chapter</strong> <span>A PDF, a photo or pasted text.</span></span>
        </a>
      </li>
    </ul>
  );
}
