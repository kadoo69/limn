"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { desk, type Work } from "@/lib/client/addChapter";
import { minutesOf, sittingsOf, WORDS_A_MINUTE, wordsIn } from "@/lib/client/chapter";
import { isStory } from "@/lib/client/story";
import { wordsFor } from "@/lib/client/words";
import type { BookGraph } from "@/lib/types";
import { By } from "../By";
import a from "./add.module.css";
import s from "./wait.module.css";

const ORDINALS = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth"];
/** A sitting longer than this, in minutes, is not called short. */
const LONGEST_SHORT = 12;
const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : more}`;
const seconds = (ms: number) => (ms < 10_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 1000)} s`);

/** What the chapter turned out to be, and the one thing to do next. */
export function FoundWords({ book, work, onSee }: { book: BookGraph; work: Work; onSee?: () => void }) {
  const sittings = sittingsOf(book);
  const each = sittings.map((x) => minutesOf(x.words));
  // The sittings shown on the page must add up to the total beside them.
  const minutes = each.length > 0 ? each.reduce((a, b) => a + b, 0) : minutesOf(wordsIn(book));
  const short = each.every((m) => m <= LONGEST_SHORT) ? "short " : "";
  const questions = book.topics?.length ?? 0;
  return (
    <>
      <p className={s.sum}>
        {questions > 0 ? many(questions, "part") : many(book.nodes.length, "idea")}. {many(minutes, "minute")} of reading
        {sittings.length > 1 ? `, in ${sittings.length} ${short}sittings` : ""}.
      </p>
      <div className={a.actions}>
        <Link className={`press ${a.press}`} href={`/read/${book.id}?start=1`}>Start</Link>
        {onSee
          ? <button type="button" className={`link ${a.link}`} onClick={onSee}>See the parts</button>
          : <Link className={`link ${a.link}`} href={`/read/${book.id}`}>See the contents</Link>}
      </div>
      <p className={s.by}>
        {work.readMs > 0 && <By model="documentAi" did="Read" />}
        <By model="105b" did="Parts and key lines found" />
      </p>
      <Made book={book} work={work} />
      <button type="button" className={s.another} onClick={desk.finish}>Add another chapter</button>
    </>
  );
}

/** How long each step took, measured here and never estimated. The lines above say which model did it. */
function Made({ book, work }: { book: BookGraph; work: Work }) {
  return (
    <details className={s.made}>
      <summary>How this was made</summary>
      <dl>
        {work.readMs > 0 && (
          <div><dt>Reading</dt><dd>{many(work.numbers.length, "page")} in {many(work.parts.length, "file")}, {seconds(work.readMs)}</dd></div>
        )}
        <div><dt>Parts and key lines</dt><dd>{work.trace.length > 0 ? `${many(work.trace.length, "call")}, ` : ""}{seconds(work.mapMs)}</dd></div>
        <div><dt>Limn, in plain code</dt><dd>matched {many(book.nodes.length, "point")} to an exact line, dropped {book.droppedUngroundedCount}</dd></div>
        <div><dt>Your reading time</dt><dd>{many(wordsIn(book), "word")} at {WORDS_A_MINUTE} a minute</dd></div>
      </dl>
    </details>
  );
}

const SOFT = [0.22, 0.8, 0.24, 1] as const;
const AFTER_COVER = 0.95;

/** The book lies open at its contents, and the questions write themselves in, in the order the pages ask them. */
export function Found({ book, width, from }: { book: BookGraph; width: number; from: { width: number; height: number } }) {
  const calm = useReducedMotion();
  const topics = book.topics ?? [];
  const t = wordsFor(book.language);
  // What a part of a story is called can give it away.
  const named = (title: string, i: number, fromBook = false) => (isStory(book) && !fromBook ? t.part(i + 1) : title);
  const sittings = sittingsOf(book);
  const groups = topics.length > 0
    ? sittings.map((sitting, i) => ({
        name: sittings.length > 1 ? `${ORDINALS[i] ?? `Sitting ${i + 1}`}${ORDINALS[i] ? " sitting" : ""}` : null,
        minutes: minutesOf(sitting.words),
        lines: topics.filter((t) => sitting.topicIds.includes(t.id)).map((t) => ({ id: t.id, words: named(t.title, topics.indexOf(t), t.fromBook), page: t.page })),
      }))
    : [{ name: null, minutes: 0, lines: book.nodes.map((n, i) => ({ id: n.id, words: named(n.title, i), page: n.pageNumber })) }];
  const order = new Map(groups.flatMap((g) => g.lines).map((line, i) => [line.id, i]));
  // Twenty questions take no longer to appear than about four seconds.
  const step = Math.min(0.34, 4 / Math.max(1, order.size));
  return (
    <motion.div
      className={s.sheet} style={{ minHeight: from.height }} lang={book.language}
      initial={calm ? false : { width: from.width }} animate={{ width }} transition={{ duration: 0.9, delay: 0.35, ease: SOFT }}
    >
      <div style={{ width }} className={s.sheetInner}>
        {groups.map((group, g) => (
          <section key={g}>
            {group.name && (
              <motion.h4 lang="en" initial={calm ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: AFTER_COVER + (order.get(group.lines[0].id) ?? 0) * step, duration: 0.4 }}>
                {group.name}<span>{many(group.minutes, "minute")}</span>
              </motion.h4>
            )}
            <ol>
              {group.lines.map((line) => {
                const at = order.get(line.id) ?? 0;
                return (
                  <motion.li
                    key={line.id} initial={calm ? false : { clipPath: "inset(-10% 100% -10% 0%)", opacity: 0.2 }} animate={{ clipPath: "inset(-10% 0% -10% 0%)", opacity: 1 }}
                    transition={{ delay: AFTER_COVER + 0.1 + at * step, duration: 0.75, ease: [0.4, 0, 0.3, 1] }}
                  >
                    <span className={s.nth}>{at + 1}</span><span className={s.asked}>{line.words}</span>
                    {line.page && <span className={s.where}>p. {line.page}</span>}
                  </motion.li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </motion.div>
  );
}
