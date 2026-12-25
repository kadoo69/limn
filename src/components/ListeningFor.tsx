"use client";

import { useEffect, useState } from "react";
import { langOfText, pageLabel, standing } from "@/lib/client/levels";
import { noteFor, type Point } from "@/lib/client/points";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { Landing } from "./Bird";
import { By } from "./By";
import { Branch, Trunk } from "./Tree";

interface Props { book: BookGraph; reader: Reader; state: ReaderState; points: Point[] }

/**
 * The points this question is after, as the branches of one tree. A branch is bare until the reader says its point,
 * and then a bird comes down on it. So the list tells how many there are and never what they are.
 */
export function ListeningFor({ book, reader, state, points }: Props) {
  const t = state.words;
  const [open, setOpen] = useState<string | null>(null);
  const said = points.filter((p) => p.state !== "blank" && p.state !== "fading" && p.state !== "shown").length;
  // The list has moved, so the pen's marks move with it.
  useEffect(() => reader.pen.refresh(), [reader, open]);
  const answered = (state.session?.turn ?? 0) > state.topicStart;
  return (
    <section className="listening-for" aria-label={t.listeningFor} data-pen-area>
      <h2>{t.listeningFor}</h2>
      <By model="prism" did="Weighed" lang={t.lang} on={answered && state.checks.scored.length > 0} />
      <p className="unseen" role="status">{t.pointsKnown(said, points.length)}</p>
      <ol>
        {points.map(({ node, state: is, said: words, righted }, i) => {
          const known = is !== "blank" && is !== "fading";
          const level = state.session?.beliefs[node.id]?.level ?? 0;
          const label =
            is === "heard" ? t.hearingNow : is === "named" ? t.named : is === "partly" ? t.partly : is === "shown" ? t.shownYou
            : is === "disputed" ? [t.otherwise, pageLabel(node, t)].filter(Boolean).join(", ")
            : is === "earned" && words ? `“${typeset(words)}”` : standing(state.session, node, t);
          const expanded = open === node.id && known;
          return (
            <li
              key={node.id} className="point" data-state={is} data-level={level} data-righted={righted}
              aria-current={state.session?.currentNodeId === node.id ? "true" : undefined}
              ref={(el) => {
                if (!el) return;
                reader.nodes.set(node.id, el);
                return () => void reader.nodes.delete(node.id);
              }}
            >
              {known ? (
                <button
                  type="button" disabled={is === "heard"} aria-expanded={is === "heard" ? undefined : expanded}
                  onClick={() => setOpen(expanded ? null : node.id)}
                >
                  <span className="point-title" lang={book.language} data-title>{node.title}</span>
                  {!expanded && righted && <small className="point-righted" lang={t.lang}>{t.righted}</small>}
                  {!expanded && <small lang={is === "earned" && words ? langOfText(words, book.language) : t.lang}>{label}</small>}
                </button>
              ) : (
                <p>
                  <span className="unseen">{t.pointBlank(i + 1)}</span>
                  {is === "fading" && <span className="point-title" lang={book.language} aria-hidden="true">{node.title}</span>}
                  {answered && state.busy === "idle" && (
                    <button type="button" className="link" onClick={() => reader.nudge(node.id)}>{t.nudge}</button>
                  )}
                </p>
              )}
              <Branch at={i}>{is === "earned" && <Landing level={level} className="point-bird" delay={0.24 + 0.16 * i} />}</Branch>
              {expanded && (
                <div className="point-more">
                  {(is === "partly" || is === "named") && <p>{noteFor(is, t)}</p>}
                  {words && <p className="said" lang={langOfText(words, book.language)}>“{typeset(words)}”</p>}
                  <button type="button" className="link" onClick={() => reader.showLine(node.id)}>{t.showOn(node.pageNumber === null ? "" : t.page(node.pageNumber))}</button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <Trunk />
    </section>
  );
}
