import Link from "next/link";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { ANSWERS } from "../../../eval/dataset";
import type { Accuracy } from "./accuracy";
import { hand } from "./hand";
import s from "./Knows.module.css";

/** Two answers from our own test set, with the marks Sarvam Prism gave them there. Nothing was said about the other two passages. */
const SHOWN = [
  { nodeId: "dexterity", mark: "known", note: "You know this" },
  { nodeId: "time-saved", mark: "new", note: "New to you" },
  { nodeId: "machines", mark: "against", note: "The book differs" },
  { nodeId: "worker-invents", mark: "new", note: "New to you" },
] as const;

/** A chapter after someone has said what they know about it: what they have goes quiet, what is new stands out. */
export function Knows({ book, accuracy }: { book: BookGraph; accuracy: Accuracy | null }) {
  const passages = SHOWN.flatMap((shown) => {
    const node = book.nodes.find((n) => n.id === shown.nodeId);
    return node ? [{ ...shown, page: node.pageNumber, text: node.verbatimPassage }] : [];
  });
  const said = SHOWN.flatMap(({ nodeId, mark }) => (mark === "new" ? [] : ANSWERS.filter((a) => a.bookId === book.id && a.nodeId === nodeId)));
  return (
    <section className={`${s.knows} ${hand}`} aria-labelledby="knows-title">
      <div className={s.words}>
        <h2 id="knows-title">It knows what you know.</h2>
        <p>Say what you already know, and the chapter marks itself. What you have goes quiet. What is new stands out.</p>
        <div className={s.said}>{said.map((a) => <p key={a.id}>{a.text}</p>)}</div>
        <p className={s.small}>
          An example from our own test answers, about {book.author}. Sarvam Prism marked them like this.
          {accuracy && ` On all ${accuracy.total} it gave the mark we expected ${accuracy.right} times. Matching keywords got ${accuracy.byKeyword}. It is a small set, and we wrote it ourselves.`}
        </p>
        <Link className="link onward" href={`/read/${book.id}`}>Try it on this chapter</Link>
      </div>
      <ol className={s.page}>
        {passages.map(({ nodeId, mark, note, page, text }) => (
          <li key={nodeId} data-mark={mark}>
            <p className={s.note}>{note}<span>page {page}</span></p>
            <p className={s.text} lang={book.language}>{typeset(text)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
