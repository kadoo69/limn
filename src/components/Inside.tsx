"use client";

import { useState } from "react";
import { partOfNode, type Part } from "@/lib/client/sittings";
import { pullOf } from "@/lib/client/readOn";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { Engraving } from "./engravings";
import { excerpt } from "./home/excerpt";
import s from "./Inside.module.css";

/** From here the list is set tighter. */
const MANY = 9;
const LONG = 150;

/** A line of the part, exactly as printed: its most telling short one, or else how it opens. */
function lineOf(book: BookGraph, parts: Part[], part: Part): { text: string; page: number } | null {
  const pull = pullOf(book, parts, part);
  if (pull) return { text: pull.verbatimPassage, page: pull.pageNumber ?? part.topic.page };
  const first = part.blocks.find((b) => b.kind === "text");
  const text = first?.rows[0]?.[0]?.sentences[0]?.trim();
  if (!first || !text) return null;
  return { text: text.length > LONG ? `${text.slice(0, text.lastIndexOf(" ", LONG))} …` : text, page: first.page };
}

/** The contents page of the book, open on the desk. The left page speaks a line from whichever part you are looking at. */
export function Inside({ book, reader, state, next }: { book: BookGraph; reader: Reader; state: ReaderState; next: string | null }) {
  const t = state.words;
  const { parts } = reader;
  const [seen, setSeen] = useState<string | null>(null);
  const shown = parts.find((p) => p.topic.id === (seen ?? next)) ?? parts[0];
  if (!shown) return null;
  const line = lineOf(book, parts, shown);
  return (
    <section className={`parts ${s.book}`} aria-labelledby="inside-title">
      <div className={s.left} aria-hidden="true">
        <svg viewBox="0 0 300 300"><Engraving bookId={book.id} line="currentColor" accent="var(--pen)" /></svg>
        {line && (
          <figure key={shown.topic.id}>
            <blockquote lang={book.language}>{typeset(excerpt(line.text))}</blockquote>
            <figcaption><span lang={book.language}>{shown.topic.title}</span>, {t.page(line.page)}</figcaption>
          </figure>
        )}
      </div>
      <div className={s.right}>
        <h2 id="inside-title">{t.parts}</h2>
        <ol data-many={parts.length > MANY || undefined}>
          {parts.map((part) => {
            const { topic, minutes } = part;
            const marks = state.known?.marks.filter((m) => partOfNode(book, parts, m.nodeId) === part) ?? [];
            const fresh = marks.filter((m) => m.mark === "new").length;
            const against = marks.filter((m) => m.mark === "against").length;
            const says = marks.length === 0 ? null : against > 0 ? t.againstCount(against) : fresh > 0 ? t.newCount(fresh) : t.youKnowThis;
            const page = part.blocks[0]?.page ?? topic.page;
            const here = topic.id === next;
            return (
              <li key={topic.id} data-next={here || undefined} data-seen={topic.id === shown.topic.id || undefined}>
                <button
                  type="button" aria-label={[t.readPart(topic.title), here && t.nextUp, t.pageLong(page), t.minutes(minutes), says].filter(Boolean).join(", ")}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setSeen(topic.id)} onFocus={() => setSeen(topic.id)} onClick={() => reader.read(topic.id)}
                >
                  <span className={s.row}>
                    <strong lang={book.language}>{topic.title}</strong>
                    <i />
                    <b>{page}</b>
                  </span>
                  <small>
                    {here && state.place !== null ? `${t.nextUp}, ${t.minutes(minutes)}` : t.minutes(minutes)}
                    {says && <em data-mark={against > 0 ? "against" : fresh > 0 ? "new" : "known"}>{says}</em>}
                  </small>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
