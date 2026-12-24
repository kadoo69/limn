import { useMemo, type CSSProperties } from "react";
import { markBlocks } from "@/lib/client/known";
import { layOut } from "@/lib/client/pageLayout";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";

/** The sheet each small page is set on before it is scaled down, in pixels. */
const SHEET = { width: 560, height: 800, pad: 52 };

/** A long book has pages past the edge of the window. Their words are set when they come near it. */
const OUT_OF_SIGHT: CSSProperties = { contentVisibility: "auto" };

/** Every page of the chapter, small, with its real words. What the reader knows goes quiet, and what is new stands out. */
export function Leaves({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  const t = state.words;
  const blocks = useMemo(() => layOut(book), [book]);
  const pages = useMemo(() => [...Map.groupBy(blocks, (b) => b.page)], [blocks]);
  const marks = useMemo(() => (state.known ? markBlocks(book, blocks, state.known.marks) : null), [book, blocks, state.known]);
  // One size of print for the whole chapter, small enough for its fullest page.
  const print = useMemo(() => {
    const letters = Math.max(...pages.map(([, own]) => own.reduce((n, b) => n + b.rows.flat().reduce((m, c) => m + c.sentences.join("").length, 60), 0)));
    const room = (SHEET.width - 2 * SHEET.pad) * (SHEET.height - 2 * SHEET.pad);
    return Math.min(19, Math.sqrt(room / (letters * 0.6)));
  }, [pages]);
  return (
    <ol className="leaves" aria-label={t.leaves} data-marked={marks !== null} data-reading={state.busy === "weighing"} style={{ "--print": `${print}px`, "--n": pages.length } as CSSProperties}>
      {pages.map(([page, own], i) => {
        const found = own.flatMap((b) => marks?.get(b.key)?.mark ?? []);
        const says = [found.includes("against") && t.youTwoDisagree, found.length > 0 && found.every((m) => m === "known") && t.youKnowThis].filter(Boolean);
        return (
          <li key={page} style={{ "--i": i } as CSSProperties}>
            <button type="button" className="leaf" aria-label={[t.pageLong(page), ...says].join(". ")} onClick={() => reader.readPage(page)}>
              <span className="leaf-sheet" style={OUT_OF_SIGHT} lang={book.language} aria-hidden="true">
                {own.map((b) => (
                  <span key={b.key} data-kind={b.kind} data-mark={marks?.get(b.key)?.mark}>{typeset(b.rows.map((row) => row.map((c) => c.sentences.join("")).join("   ")).join(" "))}</span>
                ))}
              </span>
            </button>
            <small aria-hidden="true">{page}</small>
          </li>
        );
      })}
    </ol>
  );
}
