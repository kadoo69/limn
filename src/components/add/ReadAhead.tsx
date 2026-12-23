"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import type { ReadPage, Work } from "@/lib/client/addChapter";
import type { TextRange } from "@/lib/types";
import a from "./add.module.css";
import s from "./wait.module.css";

/** The pages that can be read already: from the first one up to the first that is still missing. */
export function readable(work: Work): { page: number; words: ReadPage }[] {
  const out: { page: number; words: ReadPage }[] = [];
  for (let at = 1; at <= work.numbers.length && work.read[at]; at += 1) out.push({ page: work.numbers[at - 1], words: work.read[at] });
  return out;
}

/** The reader's own chapter, open at its first page while the rest is still being read. More pages join at the end. */
export function ReadAhead({ work }: { work: Work }) {
  const top = useRef<HTMLElement>(null);
  const pages = readable(work);
  const ready = work.phase === "ready" && work.book;
  useEffect(() => {
    const el = top.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    // Beside the words on a wide screen it is already in view. Below them, on a phone, it is brought up.
    if (el.getBoundingClientRect().top > window.innerHeight * 0.4) {
      el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  }, []);
  const start = ready ? `/read/${ready.id}?start=1` : null;
  return (
    <article ref={top} tabIndex={-1} className={s.open} lang={work.language} aria-label={work.title || "Your pages"}>
      <div className={s.text}>
        {pages.filter((p) => p.words.text.trim()).map(({ page, words }) => (
          <section key={page}>
            <span className={s.pageNumber} lang="en"><span className={a.unread}>Page </span>{page}</span>
            <PageWords page={words} />
          </section>
        ))}
        <p className={s.end} lang="en">
          {pages.length < work.numbers.length
            ? work.phase === "reading" ? "The next pages are still being read. They will join here." : "The next page could not be read."
            : start ? <>That is the whole chapter. <Link className={`link ${a.link}`} href={start}>Start with the first question</Link></> : "That is the whole chapter. Your questions are on their way."}
        </p>
      </div>
      <div className={s.shelfbar} lang="en">
        {start ? <><span>Your questions are ready</span><Link className={`press ${a.press}`} href={start}>Start</Link></> : <span>{status(work)}</span>}
      </div>
    </article>
  );
}

export function status(work: Work): string {
  const read = Object.keys(work.read).length;
  if (work.phase === "reading") return `${read} of ${work.numbers.length} pages ready to read`;
  if (work.phase === "mapping") return "Finding the questions while you read";
  if (work.phase === "ready") return "Your questions are ready";
  return work.trouble?.heading ?? "Getting your pages ready";
}

function PageWords({ page }: { page: ReadPage }) {
  const { text, blocks } = page;
  if (!blocks?.length) {
    return text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p, i) => <p key={i}>{p}</p>);
  }
  const at = (range: TextRange) => text.slice(...range);
  return blocks.map((block): ReactNode => {
    const key = block.range[0];
    if (block.kind === "heading") return block.level === 3 ? <h5 key={key}>{at(block.range)}</h5> : <h4 key={key}>{at(block.range)}</h4>;
    if (block.kind === "list") return <ul key={key}>{block.items.map((item) => <li key={item[0]}>{at(item)}</li>)}</ul>;
    if (block.kind === "table") {
      return (
        <div key={key} className={s.table}>
          <table><tbody>
            {block.rows.map((row, r) => (
              <tr key={r}>{row.map((cell, c) => (r === 0 && block.headerRow ? <th key={c} scope="col">{at(cell)}</th> : <td key={c}>{at(cell)}</td>))}</tr>
            ))}
          </tbody></table>
        </div>
      );
    }
    return <p key={key}>{at(block.range)}</p>;
  });
}
