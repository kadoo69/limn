import { langOfText, nodeById, pageLabel, standing } from "@/lib/client/levels";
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
  const t = state.words;
  const reading = state.phase === "contents";
  const belief = state.session?.beliefs[nodeId];
  const before = book.edges.filter((e) => e.to === nodeId).map((e) => nodeById(book, e.from)?.title).filter(Boolean);
  return (
    <aside className="detail" aria-label={node.title}>
      <button type="button" className="round detail-close" aria-label={t.close} onClick={() => reader.dispatch({ type: "card", nodeId: null })}>
        <CloseIcon />
      </button>
      <h2 lang={book.language}>{node.title}</h2>
      {reading ? (
        <>
          <p lang={book.language}>{node.summary}</p>
          <blockquote lang={book.language}>{typeset(node.verbatimPassage)}</blockquote>
          <div className="detail-tools">
            <button type="button" className="link" onClick={() => reader.openAt(nodeId)}>{t.showOn(pageLabel(node, t))}</button>
            <Translate reader={reader} state={state} source={book.language} id={`idea-${nodeId}`} text={node.verbatimPassage} />
          </div>
        </>
      ) : (
        <>
          <p>{t.now(standing(state.session, node, t))}</p>
          {belief?.evidenceSpan && <p className="said" lang={langOfText(belief.evidenceSpan, book.language)}>{t.youSaidLine(belief.evidenceSpan)}</p>}
          {!belief?.evidenceSpan && <p>{t.notExplained}</p>}
        </>
      )}
      {before.length > 0 && <p className="quiet">{t.buildsOn(before.join(", "))}</p>}
    </aside>
  );
}
