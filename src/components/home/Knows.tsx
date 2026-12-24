import Link from "next/link";
import { typeset } from "@/lib/client/typeset";
import { wordsFor } from "@/lib/client/words";
import type { BookGraph } from "@/lib/types";
import { ANSWERS } from "../../../eval/dataset";
import { excerpt } from "./excerpt";
import { hand } from "./hand";
import s from "./Knows.module.css";

const { youSaidLine } = wordsFor("en-IN");

/** Two things we said about this chapter, and what /api/know marked: one passage known, one that differs, and the rest new. */
const SHOWN = [
  { nodeId: "dexterity", mark: "known", note: "You know this" },
  { nodeId: "time-saved", mark: "new", note: "New to you" },
  { nodeId: "machines", mark: "against", note: "The book differs" },
  { nodeId: "worker-invents", mark: "new", note: "New to you" },
] as const;

/** A chapter after someone has said what they know about it: what they have goes quiet, what is new stands out. */
export function Knows({ book }: { book: BookGraph }) {
  const passages = SHOWN.flatMap((shown) => {
    const node = book.nodes.find((n) => n.id === shown.nodeId);
    const said = shown.mark === "new" ? undefined : ANSWERS.find((a) => a.bookId === book.id && a.nodeId === shown.nodeId)?.text;
    return node ? [{ ...shown, said, page: node.pageNumber, text: node.verbatimPassage }] : [];
  });
  return (
    <section className={`${s.knows} ${hand}`} aria-labelledby="knows-title">
      <div className={s.words}>
        <h2 id="knows-title">It knows what you know.</h2>
        <p>Say what you already know, and the chapter marks itself. What you have goes quiet. What is new stands out.</p>
        <div className={s.said}>{passages.map(({ nodeId, said }) => said && <p key={nodeId}>{said}</p>)}</div>
        <p className={s.small}>A real example. We said these two things about {book.author} and the division of labour, and Sarvam Prism marked his chapter like this.</p>
        <Link className="link onward" href={`/read/${book.id}`}>Try it on this chapter</Link>
      </div>
      <ol className={s.page}>
        {passages.map(({ nodeId, mark, note, said, page, text }) => (
          <li key={nodeId} data-mark={mark}>
            <div className={s.note}>
              <p>{note}<span>page {page}</span></p>
              {mark === "against" && <p className={s.margin}>{youSaidLine(said ?? "")}</p>}
            </div>
            <p className={s.text} lang={book.language}>{typeset(excerpt(text))}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
