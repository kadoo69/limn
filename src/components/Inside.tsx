"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { partOfNode, type Part } from "@/lib/client/sittings";
import { pullOf } from "@/lib/client/readOn";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { excerpt } from "./home/excerpt";
import s from "./Inside.module.css";
import { useTold } from "./story/useTold";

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

/** How far the road swings to a side, out of 100. */
const SWING = 30;
/** One bend of the road, a row high. The next row bends the other way, so together they are one line. The first one sets out straight down, and the last one ends at its stop. */
function bend(side: number, first: boolean, whole: boolean): string {
  const out = 50 + side * SWING;
  const from = `M50 0C${first ? 50 : 50 + side * SWING * 0.68} ${first ? 24 : 15} ${out} 28 ${out} 50`;
  return whole ? `${from}C${out} 68 ${50 + side * SWING * 0.68} 85 50 100` : from;
}

/** The parts as a road, with the ribbon of the book laid along it as far as the reader has come. Beside it, a line from whichever part you look at. A story gives no line away, and has something else beside it. */
export function Inside({ book, reader, state, next, beside }: { book: BookGraph; reader: Reader; state: ReaderState; next: string | null; beside?: ReactNode }) {
  const t = state.words;
  const { parts } = reader;
  const { named } = useTold(reader, t);
  const [seen, setSeen] = useState<string | null>(null);
  const shown = parts.find((p) => p.topic.id === (seen ?? next)) ?? parts[0];
  if (!shown) return null;
  const line = beside ? null : lineOf(book, parts, shown);
  const now = parts.findIndex((p) => p.topic.id === next);
  return (
    <section className={`parts ${s.parts}`} aria-labelledby="inside-title">
      <h2 id="inside-title">{t.parts}</h2>
      <ol className={s.road} data-many={parts.length > MANY || undefined}>
        {parts.map((part, i) => {
          const { topic, minutes } = part;
          const marks = state.known?.marks.filter((m) => partOfNode(book, parts, m.nodeId) === part) ?? [];
          const fresh = marks.filter((m) => m.mark === "new").length;
          const against = marks.filter((m) => m.mark === "against").length;
          const says = marks.length === 0 ? null : against > 0 ? t.againstCount(against) : fresh > 0 ? t.newCount(fresh) : t.youKnowThis;
          const page = part.blocks[0]?.page ?? topic.page;
          const here = i === now;
          const side = i % 2 ? -1 : 1;
          const first = i === 0;
          const last = i === parts.length - 1;
          const walked = i < now || now < 0;
          return (
            <li key={topic.id} data-walked={(walked && !last) || undefined} data-next={here || undefined} data-end={here || (walked && last) || undefined} data-seen={topic.id === shown.topic.id || undefined} style={{ "--side": side } as CSSProperties}>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path className={s.ahead} d={bend(side, first, !last)} />
                {(here || walked) && [s.under, s.ribbon, s.fold].map((name) => <path key={name} className={name} d={bend(side, first, walked && !last)} />)}
              </svg>
              <i className={s.stop} aria-hidden="true" />
              <button
                type="button" data-tour={i === Math.max(now, 0) ? "part" : undefined} aria-label={[t.readPart(named(part)), here && t.nextUp, t.pageLong(page), t.minutes(minutes), says].filter(Boolean).join(", ")}
                onPointerEnter={(e) => e.pointerType === "mouse" && setSeen(topic.id)} onFocus={() => setSeen(topic.id)} onClick={() => reader.read(topic.id)}
              >
                <span className={s.row}>
                  <strong lang={book.language}>{named(part)}</strong>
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
      {beside && <div className={s.beside}>{beside}</div>}
      {line && (
        <div className={s.says} aria-hidden="true">
          <figure key={shown.topic.id}>
            <blockquote lang={book.language}>{typeset(excerpt(line.text))}</blockquote>
            <figcaption><span lang={book.language}>{shown.topic.title}</span>, {t.page(line.page)}</figcaption>
          </figure>
        </div>
      )}
    </section>
  );
}