import Link from "next/link";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { ANSWERS } from "../../../eval/dataset";
import { excerpt } from "./excerpt";
import { hand } from "./hand";
import { Differs, Marks } from "./Knows.Marks";
import s from "./Knows.module.css";

/** Two things we said about this chapter, and what /api/know marked: one passage known, one that differs, and one of the rest, which is new. */
const SHOWN = [
  { nodeId: "dexterity", mark: "known", note: "You know this" },
  { nodeId: "time-saved", mark: "new", note: "New to you" },
  { nodeId: "machines", mark: "against", note: "The book differs" },
] as const;

/** A chapter after someone has said what they know about it: what they have goes quiet, what is new stands out. */
export function Knows({ book }: { book: BookGraph }) {
  const passages = SHOWN.flatMap((shown) => {
    const node = book.nodes.find((n) => n.id === shown.nodeId);
    const said = shown.mark === "new" ? undefined : ANSWERS.find((a) => a.bookId === book.id && a.nodeId === shown.nodeId)?.text;
    return node ? [{ ...shown, said, page: node.pageNumber, text: typeset(excerpt(node.verbatimPassage)) }] : [];
  });
  return (
    <section className={`${s.knows} ${hand}`} aria-labelledby="knows-title">
      <div className={s.words}>
        <h2 id="knows-title">It knows what you know.</h2>
        <p>Say what you already know, and the chapter marks itself. What you have goes quiet. What is new stands out.</p>
        <p className={s.small}>A real example. We said these two things about {book.author} and the division of labour, and Sarvam Prism marked his chapter like this.</p>
        <Link className="link onward" href={`/read/${book.id}`}>Try it on this chapter</Link>
      </div>
      <Marks>
        {passages.map(({ nodeId, mark, note, said, page, text }) => (
          <li key={nodeId} data-mark={mark}>
            {said && <p className={s.slip}><span><b className="unseen">You said: </b>{said}</span></p>}
            <p className={s.note}><span>{note}</span><span>page {page}</span></p>
            <p className={s.text} lang={book.language}>{mark === "against" ? <Differs>{text}</Differs> : text}</p>
          </li>
        ))}
      </Marks>
    </section>
  );
}
