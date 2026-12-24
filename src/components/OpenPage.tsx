"use client";

import { animate } from "motion";
import { useLayoutEffect, useMemo, useRef } from "react";
import { recede } from "@/lib/client/focus";
import { langOfText, nodeById } from "@/lib/client/levels";
import { layOut } from "@/lib/client/pageLayout";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { findRange } from "@/lib/client/textRange";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { clothOf } from "./Cover";
import { CloseIcon } from "./icons";
import { PageBlocks } from "./PageBlocks";
import { Translate } from "./Translate";

/** The closed book opens at one page: the book's line on the right, the reader's own words facing it. */
export function OpenPage({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  const spread = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const t = state.words;
  const node = nodeById(book, state.passageId);
  const wanted = state.openPage ?? node?.pageNumber ?? book.pages.find((p) => node && p.text.includes(node.verbatimPassage))?.page;
  const page = book.pages.find((p) => p.page === wanted)?.page ?? book.pages[0]?.page ?? 1;
  const blocks = useMemo(() => layOut(book).filter((b) => b.page === page), [book, page]);
  const { cloth, deep } = clothOf(book.id);

  useLayoutEffect(() => {
    const [box, board, words] = [spread.current, cover.current, text.current];
    if (!box || !board || !words) return;
    const range = node && findRange(words, node.verbatimPassage);
    if (range) {
      const [line, view] = [range.getBoundingClientRect(), words.getBoundingClientRect()];
      words.scrollTop += line.top + line.height / 2 - (view.top + view.height / 2);
      // In a wide table the line can start off to the right.
      const table = range.startContainer.parentElement?.closest(".page-table");
      if (table) table.scrollLeft += range.getBoundingClientRect().left - table.getBoundingClientRect().left - 24;
      recede(words, range);
    }
    const ends = node ? reader.placeSlip(node.id, words) : undefined;
    reader.pen.refresh();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return ends;

    // It grows out of the small closed book in the header, and the cover turns as it comes.
    const small = document.querySelector("[data-book]")?.getBoundingClientRect();
    const right = words.closest(".spread-page")?.getBoundingClientRect();
    const spring = { type: "spring", visualDuration: 0.62, bounce: 0 } as const;
    const moves = [animate(board, { rotateY: [180, 0] }, { ...spring, visualDuration: 0.7, delay: 0.1 })];
    if (small && right && small.width > 0) {
      const dx = small.left + small.width / 2 - (right.left + right.width / 2);
      const dy = small.top + small.height / 2 - (right.top + right.height / 2);
      moves.push(animate(box, { x: [dx, 0], y: [dy, 0], scale: [small.height / right.height, 1] }, spring));
    }
    return () => {
      moves.forEach((move) => move.complete());
      ends?.();
    };
  }, [reader, node, page]);

  return (
    <section className="spread-side" aria-label={t.fromBook}>
      <div className="spread" ref={spread} style={{ "--cloth": cloth, "--cloth-deep": deep } as React.CSSProperties}>
        <div className="spread-cover" ref={cover}>
          <div className="spread-outside" aria-hidden="true" />
          <div className="spread-inside">
            {state.said ? (
              <>
                <p className="spread-label">{t.youSaid}</p>
                <blockquote className="spread-said" lang={langOfText(state.said, book.language)} data-long={state.said.length > 130}>“{typeset(state.said)}”</blockquote>
              </>
            ) : (
              node && <h2 lang={book.language}>{node.title}</h2>
            )}
            {node && state.live && <Translate reader={reader} state={state} source={book.language} id={`idea-${node.id}`} text={node.verbatimPassage} />}
          </div>
        </div>
        <div className="spread-page">
          <p className="spread-label">{state.said ? t.bookSays : t.fromBook}, {t.page(page)}</p>
          <div className="spread-text" lang={book.language} ref={text} data-scroller data-focus-root tabIndex={0} role="region" aria-label={t.pageLong(page)}>
            <PageBlocks blocks={blocks} cell={(c) => c.sentences.map((s, i) => <span key={i} data-part>{typeset(s)}</span>)} />
          </div>
        </div>
        <button type="button" className="round spread-close" aria-label={t.closeBook} onClick={reader.shutPage}><CloseIcon /></button>
      </div>
    </section>
  );
}
