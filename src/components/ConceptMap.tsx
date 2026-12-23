"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { LEVEL_WORDS, levelOf, pageLabel, SOAKED, WASH } from "@/lib/client/levels";
import { arrangeRows, cardWidth, columnsFor, placeMap, type Cell } from "@/lib/client/mapLayout";
import { seeded } from "@/lib/client/penGeometry";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph, ConceptNode, MasteryLevel } from "@/lib/types";

interface Size { width: number; heights: Record<string, number> }

export function ConceptMap({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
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
                data-held={edge.from === inHand || edge.to === inHand} data-open={levelOf(session, edge.from) >= SOAKED}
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
          <Idea key={node.id} node={node} cell={cells.get(node.id)} width={cardWidth(width)} reader={reader} state={state} lang={book.language} />
        ))}
      </ul>
    </div>
  );
}

interface IdeaProps { node: ConceptNode; cell: Cell | undefined; width: number; reader: Reader; state: ReaderState; lang: string }

function Idea({ node, cell, width, reader, state, lang }: IdeaProps) {
  const level = levelOf(state.session, node.id);
  const recalling = state.phase !== "reading";
  const disputed = state.session?.beliefs[node.id]?.status === "misconception";
  const current = recalling && state.session?.currentNodeId === node.id;
  const page = pageLabel(node);
  const detail = !recalling ? page : disputed ? ["Look again", page].filter(Boolean).join(", ") : LEVEL_WORDS[level];
  const wet = useMemo(() => wetCorner(node.id), [node.id]);
  const attach = useCallback((el: HTMLElement | null) => (el ? reader.motion.attach(node.id, el) : undefined), [reader, node.id]);
  return (
    <li>
      <button
        type="button"
        className="idea"
        data-level={level}
        data-disputed={disputed}
        aria-current={current ? "true" : undefined}
        aria-expanded={state.cardId === node.id}
        style={{ width, left: cell?.x ?? 0, top: cell?.y ?? 0 }}
        ref={attach}
        onClick={() => reader.dispatch({ type: "card", nodeId: state.cardId === node.id ? null : node.id })}
      >
        <Ink corner={wet} />
        <span className="idea-title" lang={lang}><span>{node.title}</span></span>
        <span className="idea-detail">{detail}</span>
      </button>
    </li>
  );
}

/** Watercolour that enters from one corner, and the full soak behind it. MapMotion moves both, unless a level fixes them. */
export function Ink({ corner, level }: { corner: CSSProperties; level?: MasteryLevel }) {
  const wash = level === undefined ? undefined : { transform: `scale(${WASH[level].scale})`, opacity: WASH[level].opacity };
  const soak = level === undefined ? undefined : { opacity: level >= SOAKED ? 1 : 0 };
  return (
    <span className="ink" aria-hidden="true">
      <i className="ink-soak" data-soak style={soak} />
      <span className="ink-at" style={corner}><i className="ink-wash" data-wash style={wash} /></span>
    </span>
  );
}

/** Where the ink enters an idea, and which way up the bloom lies. The same every time for one idea. */
export function wetCorner(seed: string): CSSProperties {
  const random = seeded(seed);
  return { left: random() < 0.5 ? "8%" : "92%", top: random() < 0.35 ? "10%" : "92%", rotate: `${Math.round(random() * 360)}deg` };
}
