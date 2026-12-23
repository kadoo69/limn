"use client";

import { useRef, useState } from "react";
import { desk, SHORT_PAGES, type AddState, type Range, type Source } from "@/lib/client/addChapter";
import { MAX_PAGES } from "@/lib/client/chapter";
import { Contents } from "./Contents";
import { Details } from "./Details";
import { PageFace } from "./PageFace";
import { PageStrip } from "./PageStrip";
import { SceneTop } from "./SceneTop";
import s from "./add.module.css";

const plural = (n: number) => (n === 1 ? "1 page" : `${n.toLocaleString("en-IN")} pages`);

export function ChoosePages({ state, source, live }: { state: AddState; source: Extract<Source, { kind: "pdf" }>; live: boolean | null }) {
  const { book, range, next, entry } = source;
  const [look, setLook] = useState({ page: range?.from ?? 1 });
  const pick = useRef<HTMLDivElement>(null);
  const short = book.pages <= SHORT_PAGES;
  const count = range ? range.to - range.from + 1 : 0;
  const open = next === "to";
  const listed = book.contents.length > 0 && !short;
  const [them, leave] = count === 1 ? ["it", "This page leaves"] : ["them", `${count === book.pages ? "All" : "Only these"} ${count} pages leave`];

  return (
    <section className={s.choose} data-listed={listed} aria-label="Choose a chapter">
      <SceneTop
        art={<span className={s.jacket}><PageFace number={1} load={book.face} /></span>}
        title={book.title}
        line={`${plural(book.pages)}, open in this browser only`}
        other="Use another file"
      />
      {listed && <Contents entries={book.contents} pages={book.pages} title={book.title} chosen={entry} onChoose={({ from }) => {
        setLook({ page: from });
        // On a phone the pages are below the contents, so the choice brings them up.
        requestAnimationFrame(() => pick.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
      }} />}
      <div ref={pick} className={s.pick}>
        {!short && (
          <div className={s.pickSaid}>
            {!range && <p role="status">{listed ? "Choose a chapter" : "Tap the first page of your chapter"}</p>}
            {open && <p role="status">Now tap its last page</p>}
            {range && !open && <Pages range={range} most={book.pages} count={count} onLook={(page) => setLook({ page })} />}
          </div>
        )}
        <PageStrip book={book} range={range} open={open} look={look} onTap={short ? undefined : (page) => desk.tap(page)} />
        <Details
          state={state} live={live} ready={range !== null && !open}
          action={count === book.pages ? "Find the questions" : `Read ${count === 1 ? "this page" : `these ${count} pages`}`}
          sends={!range || open ? "Nothing has left this device. Only the pages you choose will." : `${leave} this device. Sarvam Document AI reads ${them} and keeps ${them} for 8 days.`}
        />
      </div>
    </section>
  );
}

function Pages({ range, most, count, onLook }: { range: Range; most: number; count: number; onLook: (page: number) => void }) {
  return (
    <p className={s.numbers}>
      Pages
      <PageNumber key={`a${range.from}`} label="First page" value={range.from} most={most} onSet={(from) => {
        desk.choose({ from, to: Math.max(from, range.to) });
        onLook(from);
      }} />
      to
      <PageNumber key={`b${range.to}`} label="Last page" value={range.to} most={most} onSet={(to) => {
        desk.choose({ from: Math.min(range.from, to), to });
        onLook(to);
      }} />
      <span className={s.count}>{count === MAX_PAGES ? `${count} pages, the most at one time` : plural(count)}</span>
    </p>
  );
}

function PageNumber({ label, value, most, onSet }: { label: string; value: number; most: number; onSet: (page: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  const commit = () => {
    const page = Math.round(Number(draft));
    if (!draft || page < 1 || page > most) setDraft(String(value));
    else if (page !== value) onSet(page);
  };
  return (
    <input
      className={s.number} inputMode="numeric" aria-label={label} value={draft} style={{ width: `${Math.max(2, String(most).length) + 1}ch` }}
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        onSet(Math.min(most, Math.max(1, value + (e.key === "ArrowUp" ? 1 : -1))));
      }}
    />
  );
}
