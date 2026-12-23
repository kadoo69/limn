"use client";

import { useState } from "react";
import { desk, type Range } from "@/lib/client/addChapter";
import { MAX_PAGES } from "@/lib/client/chapter";
import type { Entry } from "@/lib/client/pdf/outline";
import s from "./add.module.css";

const span = ({ from, to }: Range) => (from === to ? `${from}` : `${from}–${to}`);

interface Props { entries: Entry[]; pages: number; title: string; chosen: string | null; onChoose: (range: Range) => void }

/** The book's own contents page. A line that is too long for one chapter opens to show what is inside it. */
export function Contents({ entries, pages, title, chosen, onChoose }: Props) {
  const choose = (entry: Entry) => {
    desk.choose(entry, { entry: entry.id, title: entry.title });
    onChoose(entry);
  };
  const whole: Entry = { id: "whole", title, from: 1, to: pages, children: [] };
  return (
    <nav className={s.contents} aria-label="Contents">
      <ol>
        {pages <= MAX_PAGES && (
          <li>
            <button type="button" className={s.line} aria-pressed={chosen === whole.id} onClick={() => choose(whole)}>
              <span className={s.lineTitle}><em>All of it</em></span><i /><span className={s.linePages}>{span(whole)}</span>
            </button>
          </li>
        )}
        {entries.map((entry) => <Line key={entry.id} entry={entry} chosen={chosen} choose={choose} />)}
      </ol>
    </nav>
  );
}

function Line({ entry, chosen, choose }: { entry: Entry; chosen: string | null; choose: (entry: Entry) => void }) {
  const long = entry.to - entry.from + 1 > MAX_PAGES;
  const [open, setOpen] = useState(long && entry.children.length > 0);
  return (
    <li>
      <div className={s.lineRow}>
        <button type="button" className={s.line} aria-pressed={chosen === entry.id} onClick={() => choose(entry)}>
          <span className={s.lineTitle}>{entry.title}</span><i /><span className={s.linePages}>{span(entry)}</span>
        </button>
        {entry.children.length > 0 && (
          <button type="button" className={s.more} aria-expanded={open} aria-label={`Parts of ${entry.title}`} onClick={() => setOpen(!open)}><span /></button>
        )}
      </div>
      {open && <ol>{entry.children.map((child) => <Line key={child.id} entry={child} chosen={chosen} choose={choose} />)}</ol>}
    </li>
  );
}
