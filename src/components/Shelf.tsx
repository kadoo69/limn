import Link from "next/link";
import type { CSSProperties } from "react";
import type { BookGraph } from "@/lib/types";
import { twoLines } from "./Cover";
import { bindingOf, PLAIN, shelved, thicknessOf, wordsIn } from "./home/bindings";
import s from "./Shelf.module.css";
import { Stand } from "./Stand";
import { Volume } from "./Volume";
import weave from "./weave.webp";

/** An unhurried adult pace for printed prose. */
const WORDS_A_MINUTE = 240;
const minutes = (words: number) => Math.max(1, Math.round(words / WORDS_A_MINUTE));

/** Every sample, spine out, with an unprinted book at the end for the reader's own. */
export function Shelf({ books }: { books: BookGraph[] }) {
  const row = shelved(books);
  const middle = row.length / 2;
  // Seen from the middle of the row, each book shows a little of the side that faces you, and the nearer one stands in front.
  const seat = (i: number) => ({ "--rest": `${(90 + ((i - middle) / middle) * 3).toFixed(2)}deg`, "--near": Math.round(middle - Math.abs(i - middle)) }) as CSSProperties;
  return (
    <div className={s.stand}>
      <Board />
      <ul className={s.shelf}>
        {row.map((book, i) => {
          const { tall, back = book.title, by = book.author?.split(" ").at(-1) ?? "" } = bindingOf(book.id);
          const words = wordsIn(book);
          return (
            <Stand key={book.id} bookId={book.id} style={seat(i)}>
              <Link href={`/read/${book.id}`}>
                <Volume tall={tall} thick={thicknessOf(book)} back={back} by={by} bookId={book.id} title={twoLines(book.title)} author={book.author ?? ""} lang={book.language} weave={weave.src} />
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
    </div>
  );
}

/** The board the books stand on, cut from the same paper as the stories, with a plant at one end and a cup at the other. */
function Board() {
  return (
    <span className={s.board} aria-hidden="true">
      <svg className={s.plant} viewBox="0 0 120 210">
        <path fill="#d39d7a" d="M56 150C30 128 10 92 14 52C40 72 54 104 60 138C54 92 62 40 92 8C106 52 92 104 72 142C80 122 96 108 114 104C112 128 94 144 72 152Z" />
        <path fill="#b5603c" d="M58 150C46 126 34 104 20 66C40 90 54 116 62 146C66 104 74 62 90 24C92 68 82 112 68 150Z" />
        <path fill="#7a3f28" d="M24 150H102V164H24Z" /><path fill="#b5603c" d="M30 164H96L88 210H38Z" />
      </svg>
      <svg className={s.cup} viewBox="0 0 120 100">
        <path fill="#7a3f28" d="M6 78H112V100H6Z" /><path fill="#fdf6ea" d="M12 83H112V95H12Z" />
        <path fill="#ecd9bf" d="M28 34H84V58C84 84 28 84 28 58Z" /><path fill="none" stroke="#ecd9bf" strokeWidth="7" d="M84 42C104 38 104 66 81 64" />
        <path fill="#d39d7a" d="M28 34H84V41H28Z" />
      </svg>
      <i />
    </span>
  );
}
