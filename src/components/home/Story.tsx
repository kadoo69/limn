import { typeset } from "@/lib/client/typeset";
import type { ExampleAnswer } from "@/lib/client/chapter";
import type { BookGraph } from "@/lib/types";
import { Leaf } from "./Leaf";
import s from "./Story.module.css";
import { Thread } from "./Thread";

const TOPIC = "different-jobs";
const SAID = "self-interest";
const CAUGHT = "talent-effect";

/** What happens in a chapter, told once with one reader's two answers about Adam Smith. */
export function Story({ book, examples }: { book: BookGraph; examples: ExampleAnswer[] }) {
  const topic = book.topics?.find((t) => t.id === TOPIC);
  const node = book.nodes.find((n) => n.id === CAUGHT);
  const page = book.pages.find((p) => p.page === node?.pageNumber);
  const spoken = examples.find((e) => e.label === "Answering in Hinglish")?.text;
  const wrong = examples.find((e) => e.label === "A common mistake")?.text.split(",")[0];
  if (!topic || !node || !page || !spoken || !wrong) return null;
  const at = page.text.indexOf(node.verbatimPassage);
  const after = `${page.text.slice(at + node.verbatimPassage.length).split(/\s+/).slice(0, 88).join(" ")} …`;

  return (
    <Thread>
      <section className={s.say}>
        <h2>Say it the way you talk.</h2>
        <blockquote lang="hi-Latn"><span data-knot="under">{spoken}</span></blockquote>
        <p>English, Hindi, Hinglish or nine more Indian languages. An example answer about a page of Adam Smith.</p>
      </section>

      <section className={s.see}>
        <div>
          <h2>Watch it land.</h2>
          <p>You get one question at a time. When you explain a point, it writes itself in.</p>
        </div>
        <div className={s.asked}>
          <h3>{topic.question}</h3>
          <ol>
            {topic.nodeIds.map((id, i) => {
              const title = book.nodes.find((n) => n.id === id)?.title;
              return id === SAID ? <li key={id} data-knot="left"><span>{title}</span></li> : <li key={id}><span className="unseen">Point {i + 1}, not said yet</span></li>;
            })}
          </ol>
        </div>
      </section>

      <section className={s.caught}>
        <div>
          <blockquote data-knot="right"><p>{wrong}.</p></blockquote>
          <h2>Get caught by the page, not by the exam.</h2>
          <p>Smith says the opposite. The book opens at the line, and that line is all you read again.</p>
        </div>
        <Leaf bookId={book.id} folio={page.page}>
          <p><mark data-knot="line">… {typeset(node.verbatimPassage)}</mark>{typeset(after)}</p>
        </Leaf>
      </section>
    </Thread>
  );
}
