import type { ExampleAnswer } from "@/lib/client/chapter";
import { nodeById, pageLabel } from "@/lib/client/levels";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { AnswerDock } from "./AnswerDock";
import { ChecksPanel } from "./ChecksPanel";
import { LastTurn } from "./LastTurn";
import { Question } from "./Question";

interface Props { book: BookGraph; reader: Reader; state: ReaderState; examples: ExampleAnswer[] }

export function RecallPanel({ book, reader, state, examples }: Props) {
  return (
    <section className="recall" aria-label="Recall">
      <div className="recall-page" data-scroller>
        <Question state={state}>
          {state.session?.currentAction === "complete" && (
            <button type="button" className="press" onClick={reader.finish}>See the whole chapter</button>
          )}
        </Question>
        <Slip book={book} reader={reader} nodeId={state.passageId} />
        {state.last && <LastTurn book={book} reader={reader} state={state} turn={state.last} />}
        <ChecksPanel book={book} state={state} />
      </div>
      <AnswerDock book={book} reader={reader} state={state} examples={examples} />
    </section>
  );
}

/** The few lines of the book the pen has opened. The rest stays closed. */
export function Slip({ book, reader, nodeId }: { book: BookGraph; reader: Reader; nodeId: string | null }) {
  const node = nodeById(book, nodeId);
  if (!node) return null;
  return (
    <figure key={node.id} className="slip" ref={(el) => reader.placeSlip(node.id, el)}>
      <figcaption>From the book{node.pageNumber !== null && `, ${pageLabel(node)}`}</figcaption>
      <blockquote lang={book.language} data-block>{typeset(node.verbatimPassage)}</blockquote>
    </figure>
  );
}
