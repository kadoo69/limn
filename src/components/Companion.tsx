import { langOfText } from "@/lib/client/levels";
import type { ReaderState } from "@/lib/client/readerState";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";

/** Beside the page, only when this book has answered the reader: what they said, for as long as they read on. */
export function Companion({ book, state }: { book: BookGraph; state: ReaderState }) {
  const { belief, words: t } = state;
  if (!belief) return null;
  return (
    <aside className="companion">
      <h2>{t.youBelieved}</h2>
      <blockquote lang={langOfText(belief.text, book.language)}>“{typeset(belief.text)}”</blockquote>
    </aside>
  );
}
