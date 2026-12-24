import { nodesOf, planSkip } from "@/lib/client/readOn";
import { partOfNode, partsOf } from "@/lib/client/sittings";
import type { BookGraph, ConceptNode } from "@/lib/types";
import s from "./Losing.module.css";
import { LosingBook } from "./LosingBook";

/** The printed paragraph an idea is in, and where in it the author's line starts. */
function placeOf(book: BookGraph, node: ConceptNode) {
  const printed = book.pages.find((p) => p.page === node.pageNumber);
  const text = printed?.text.split(/\n\s*\n/).find((p) => p.includes(node.verbatimPassage));
  return printed && text ? { page: printed.page, text, at: text.indexOf(node.verbatimPassage) } : null;
}

/** A reader on the first page who has had enough: the same plan the reading screen makes, on the real chapter. */
export function Losing({ book }: { book: BookGraph }) {
  const parts = partsOf(book);
  const ahead = book.nodes.map(({ id }) => ({ id, part: partOfNode(book, parts, id)?.topic.id ?? null }));
  const plan = planSkip(ahead, ahead[0]?.part ?? null);
  const land = plan && nodesOf(book, [plan.land])[0];
  const place = land && placeOf(book, land);
  const passed = nodesOf(book, plan?.missed ?? []).flatMap((node) => {
    const from = placeOf(book, node);
    return from ? [{ say: node.keyMechanism, page: from.page, text: from.text }] : [];
  });
  if (!land || !place || passed.length === 0) return null;
  // The page is opened at the start of the sentence the line is in, so it can be read from there.
  const before = place.text.slice(0, place.at);
  const start = Math.max(0, ...[...before.matchAll(/[.?!]\s+(?=\p{Lu})/gu)].map((m) => m.index + m[0].length));
  return (
    <section id="losing" className={s.losing} aria-labelledby="losing-title">
      <h2 id="losing-title">It knows when it is losing you.</h2>
      <p>Say so. The book folds away what you would have skipped, tells you what was in it, and opens at the next line worth reading.</p>
      <LosingBook
        id={book.id} title={book.title} author={book.author ?? ""} lang={book.language} passed={passed}
        land={{ page: place.page, before: (start > 0 ? "… " : "") + before.slice(start), line: land.verbatimPassage, after: place.text.slice(place.at + land.verbatimPassage.length) }}
      />
    </section>
  );
}
