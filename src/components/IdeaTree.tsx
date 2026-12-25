"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { EXPLAINED, isDisputed, levelOf, pageLabel } from "@/lib/client/levels";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { growTree, rootsOf } from "@/lib/client/tree";
import type { BookGraph } from "@/lib/types";
import { IdeaDetail } from "./IdeaDetail";
import s from "./IdeaTree.module.css";

/** More ideas than this and the crown would be a thicket. */
const MOST = 24;
/** Five papers, one for each part, then round again. */
const PAPERS = 5;

/** The ideas of the chapter, growing out of the open book. Each colour is a part, and a leaf opens to the author's own line. */
export function IdeaTree({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  const t = state.words;
  const root = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [grown, setGrown] = useState(false);
  const [near, setNear] = useState<string | null>(null);

  useEffect(() => {
    const box = root.current;
    if (!box) return;
    const size = new ResizeObserver(() => setWidth(box.clientWidth));
    size.observe(box);
    const seen = new IntersectionObserver(([{ isIntersecting }]) => {
      if (!isIntersecting) return;
      setGrown(true);
      seen.disconnect();
    }, { rootMargin: "0px 0px -22% 0px" });
    seen.observe(box);
    return () => {
      size.disconnect();
      seen.disconnect();
    };
  }, []);

  const parts = reader.parts;
  const tree = useMemo(() => (width > 0 ? growTree(book, parts.map((p) => p.topic.nodeIds), width) : null), [book, parts, width]);
  if (book.nodes.length < 3 || book.nodes.length > MOST) return null;

  const session = state.saved ?? state.session;
  const told = new Set(state.known?.marks.filter((m) => m.mark === "known").map((m) => m.nodeId));
  const held = near ?? state.cardId;
  const lit = held ? rootsOf(book, held) : null;
  const paper = (id: string) => Math.max(0, parts.findIndex((p) => p.topic.nodeIds.includes(id))) % PAPERS;
  const nodes = new Map(book.nodes.map((n) => [n.id, n]));
  // Reading order, not the order they were placed in, so the keyboard climbs from the first page to the last.
  const leaves = tree?.leaves.toSorted((a, b) => (nodes.get(a.id)?.pageNumber ?? 0) - (nodes.get(b.id)?.pageNumber ?? 0)) ?? [];
  return (
    <section className={s.grove} aria-labelledby="grove-title" data-pen-area>
      <header>
        <h2 id="grove-title">{reader.hasMap ? t.mapLabel : t.treeLabel}</h2>
        <p>{reader.hasMap ? t.treeLinked : t.treeHint}</p>
      </header>
      <ul className={s.key}>
        {parts.map((p, i) => <li key={p.topic.id} data-paper={i % PAPERS} lang={book.language}>{p.topic.title}</li>)}
      </ul>
      <div ref={root} className={s.tree} data-grown={grown || undefined} data-held={lit ? "" : undefined} style={{ height: tree?.height ?? 640, "--sun": `${Math.round(Math.min(620, width * 0.82, (tree?.height ?? 0) * 0.82))}px` } as CSSProperties}>
        <span className={s.sun} aria-hidden="true" />
        <span className={s.book} aria-hidden="true"><i /></span>
        {tree && (
          <>
            <svg className={s.wood} width={tree.width} height={tree.height} aria-hidden="true">
              {tree.sprigs.map((p, i) => (
                <path key={i} className={s.sprig} data-shade={i % 3} d="M0 0C-7 -8 -7 -20 0 -28C7 -20 7 -8 0 0Z" transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.turn}) scale(${p.size})`} />
              ))}
              {tree.branches.map((b) => <path key={b.key} d={b.shape} data-lit={lit?.has(b.tip) && (b.from === null || lit.has(b.from)) ? "" : undefined} />)}
            </svg>
            <ul>
              {leaves.map(({ id, x, y, tilt }) => {
                const node = nodes.get(id);
                if (!node) return null;
                const mine = told.has(id) || (levelOf(session, id) >= EXPLAINED && !isDisputed(session, id));
                return (
                  <li key={id} style={{ left: x, top: y, width: tree.leaf, "--tilt": `${tilt}deg`, "--late": `${Math.round(260 + (1 - y / tree.height) * 1150)}ms` } as CSSProperties}>
                    <button
                      type="button" className={s.leaf} data-tour="leaf" data-paper={paper(id)} data-side={x < tree.width / 2 ? "left" : "right"} data-lit={lit?.has(id) ? "" : undefined} aria-expanded={state.cardId === id}
                      onPointerEnter={(e) => e.pointerType === "mouse" && setNear(id)} onPointerLeave={() => setNear(null)} onFocus={() => setNear(id)} onBlur={() => setNear(null)}
                      onClick={() => reader.dispatch({ type: "card", nodeId: state.cardId === id ? null : id })}
                    >
                      <strong lang={book.language}>{node.title}</strong>
                      <small>{pageLabel(node, t)}{mine && <>, {t.youKnowThis.toLowerCase()}</>}</small>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
      {state.cardId && <IdeaDetail key={state.cardId} book={book} reader={reader} state={state} nodeId={state.cardId} />}
    </section>
  );
}
