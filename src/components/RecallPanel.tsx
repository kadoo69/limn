import { nodeById, pageLabel } from "@/lib/client/levels";
import type { Reader } from "@/lib/client/reader";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";

/** The opened line on its own. The recording on Home uses it. */
export function Slip({ book, reader, nodeId }: { book: BookGraph; reader: Reader; nodeId: string | null }) {
  const node = nodeById(book, nodeId);
  if (!node) return null;
  const t = reader.getState().words;
  return (
    <figure key={node.id} className="slip" data-focus-root ref={(el) => reader.placeSlip(node.id, el)}>
      <figcaption>{t.fromBook}{node.pageNumber !== null && `, ${pageLabel(node, t)}`}</figcaption>
      <blockquote lang={book.language} data-block>{typeset(node.verbatimPassage)}</blockquote>
    </figure>
  );
}
