import { LEVEL_WORDS, levelOf, nodeById, pageLabel } from "@/lib/client/levels";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph } from "@/lib/types";
import { typeset } from "@/lib/client/typeset";
import { CloseIcon } from "./icons";
import { Translate } from "./Translate";

/** One idea up close. Once the book is closed it shows only what the reader has said about it. */
export function IdeaDetail({ book, reader, state, nodeId }: { book: BookGraph; reader: Reader; state: ReaderState; nodeId: string }) {
  const node = nodeById(book, nodeId);
  if (!node) return null;
  const reading = state.phase === "reading";
  const belief = state.session?.beliefs[nodeId];
  const before = book.edges.filter((e) => e.to === nodeId).map((e) => nodeById(book, e.from)?.title).filter(Boolean);
  return (
    <aside className="detail" aria-label={node.title}>
      <button type="button" className="round detail-close" aria-label="Close" onClick={() => reader.dispatch({ type: "card", nodeId: null })}>
        <CloseIcon />
      </button>
      <h2 lang={book.language}>{node.title}</h2>
      {reading ? (
        <>
          <p lang={book.language}>{node.summary}</p>
          <blockquote lang={book.language}>{typeset(node.verbatimPassage)}</blockquote>
          <div className="detail-tools">
            <button type="button" className="link" onClick={() => reader.showOnPage(nodeId)}>Show it on {pageLabel(node) || "the page"}</button>
            <Translate reader={reader} state={state} source={book.language} id={`idea-${nodeId}`} text={node.verbatimPassage} />
          </div>
        </>
      ) : (
        <>
          <p>Now: {LEVEL_WORDS[levelOf(state.session, nodeId)].toLowerCase()}</p>
          {belief?.evidenceSpan && <p className="said">You said, “{belief.evidenceSpan}”</p>}
          {!belief?.evidenceSpan && <p>You have not explained this one yet.</p>}
        </>
      )}
      {before.length > 0 && <p className="quiet">Builds on {before.join(", ")}.</p>}
    </aside>
  );
}
