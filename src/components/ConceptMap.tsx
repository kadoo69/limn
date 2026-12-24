"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { EXPLAINED, isDisputed, levelOf, pageLabel, standing } from "@/lib/client/levels";
import { arrangeRows, columnsFor, placeMap, type Cell } from "@/lib/client/mapLayout";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph, ConceptNode } from "@/lib/types";

interface Size { width: number; heights: Record<string, number> }

interface MapProps {
  book: BookGraph;
  reader: Reader;
  state: ReaderState;
  /** Ideas the reader is being asked about. They keep their place and lose their name. */
  hidden?: string[];
}

export function ConceptMap({ book, reader, state, hidden }: MapProps) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ width: 0, heights: {} });
  const { session, opened } = state;

  // Ideas are measured rather than guessed, so long Hindi titles never spill out of them.
  useEffect(() => {
    const root = box.current;
    if (!root) return;
    const watcher = new ResizeObserver(() => {
      const heights: Record<string, number> = {};
      for (const [id, el] of reader.nodes) heights[id] = el.offsetHeight;
      // Flushed at once, so a new size never shows for a frame with the old places.
      if (root.clientWidth > 0) flushSync(() => setSize({ width: root.clientWidth, heights }));
    });
    watcher.observe(root);
    for (const el of reader.nodes.values()) watcher.observe(el);
    return () => watcher.disconnect();
  }, [reader]);

  const { width, heights } = size;
  const columns = columnsFor(width);
  const rows = useMemo(() => arrangeRows(book, columns), [book, columns]);
  const placed = useMemo(() => placeMap(book, rows, width, heights), [book, rows, width, heights]);
  useLayoutEffect(() => {
    if (box.current && width > 0) reader.motion.travel(box.current, placed.cells);
    reader.pen.refresh();
  }, [reader, placed, width]);
  useEffect(() => {
    void reader.motion.pour(book.nodes.map((n) => [n.id, levelOf(session, n.id)]), opened);
  }, [reader, book, session, opened]);

  const cells = new Map(placed.cells.map((c) => [c.id, c]));
  const order = rows.flat().map((id) => book.nodes.find((n) => n.id === id)).filter((n) => n !== undefined);
  // The idea in hand shows every link it has, including the ones a longer route already tells.
  const inHand = state.cardId ?? (state.phase === "recall" ? session?.currentNodeId : null);

  return (
    <div className="map" ref={box} style={{ height: placed.height }} data-ready={width > 0}>
      <svg className="map-links" width={width} height={placed.height} aria-hidden="true">
        <g data-links>
          {placed.edges.map((edge) => {
            const key = `${edge.from}>${edge.to}`;
            return (
              <g
                key={key} data-relation={edge.relation} data-implied={edge.implied}
                data-held={edge.from === inHand || edge.to === inHand} data-open={levelOf(session, edge.from) >= EXPLAINED}
              >
                <path className="ribbon" d={edge.ribbon} />
                {/* The centre line. The pen and the beads travel on it. */}
                <path
                  className="route" d={edge.path}
                  ref={(el) => {
                    if (!el) return;
                    reader.edges.set(key, el);
                    return () => void reader.edges.delete(key);
                  }}
                />
              </g>
            );
          })}
        </g>
        <g data-beads />
      </svg>
      <ul>
        {order.map((node) => (
          <Idea key={node.id} node={node} cell={cells.get(node.id)} width={placed.card} reader={reader} state={state} lang={book.language} hidden={hidden?.includes(node.id) ?? false} />
        ))}
      </ul>
    </div>
  );
}

interface IdeaProps { node: ConceptNode; cell: Cell | undefined; width: number; reader: Reader; state: ReaderState; lang: string; hidden: boolean }

function Idea({ node, cell, width, reader, state, lang, hidden }: IdeaProps) {
  const { session, words } = state;
  const level = levelOf(session, node.id);
  const recalling = state.phase !== "contents";
  const disputed = recalling && isDisputed(session, node.id);
  const current = state.phase === "recall" && session?.currentNodeId === node.id;
  const attach = useCallback((el: HTMLElement | null) => (el ? reader.motion.attach(node.id, el) : undefined), [reader, node.id]);
  return (
    <li>
      <button
        type="button"
        className="idea"
        data-level={level}
        disabled={hidden}
        data-hidden={hidden}
        aria-label={hidden ? words.levels[0] : undefined}
        data-disputed={disputed}
        // An untouched idea shows only its name. The label stays in place unseen, so nothing jumps when it is earned.
        data-untouched={recalling && level === 0 && !disputed}
        aria-current={current ? "true" : undefined}
        aria-expanded={state.cardId === node.id}
        style={{ width, left: cell?.x ?? 0, top: cell?.y ?? 0 }}
        ref={attach}
        onClick={() => reader.dispatch({ type: "card", nodeId: state.cardId === node.id ? null : node.id })}
      >
        <span className="idea-ink" aria-hidden="true"><i data-wash /></span>
        <span className="idea-title" lang={lang}>
          <span data-title>{node.title}<svg className="idea-mark" viewBox="0 0 200 8" preserveAspectRatio="none" aria-hidden="true"><path d="M0 4.4C34 2.4 70 2 112 2.9S172 3.700 200 1.800C172 5.300 142 5.700 108 4.900S36 4.300 0 6.100Z" /></svg></span>
        </span>
        <span className="idea-detail">{recalling ? standing(session, node, words) : pageLabel(node, words)}</span>
      </button>
    </li>
  );
}
