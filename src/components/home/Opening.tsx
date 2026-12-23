"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type CSSProperties } from "react";
import type { Recording } from "@/lib/client/reader";
import type { BookGraph } from "@/lib/types";
import { twoLines } from "../Cover";
import { Volume } from "../Volume";
import weave from "../weave.webp";
import { bindingOf } from "./bindings";
import { Hero } from "./Hero";
import s from "./Opening.module.css";
import { findUnfinished, type Unfinished } from "./progress";

interface Props { sample: BookGraph; page: BookGraph; played: BookGraph | null; recording: Recording | null; outlines: BookGraph[] }

const never = () => () => {};

/** Runs before the first paint, so someone who has a book here never sees the introduction flash by. */
const RETURNING = `try{for(var i=0;i<localStorage.length;i++){if(/^deepread:(session|book):/.test(localStorage.key(i))){document.documentElement.dataset.returning="true";break}}}catch(e){}`;

/** A first visit opens on the page to try. After that, Home opens on the reader's own book. */
export function Opening({ outlines, ...hero }: Props) {
  const [look] = useState(() => {
    let found: Unfinished | null | undefined;
    return () => (found === undefined ? (found = findUnfinished(outlines)) : found);
  });
  const unfinished = useSyncExternalStore(never, look, () => undefined);
  const [again, setAgain] = useState(false);
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: RETURNING }} />
      <div className={unfinished === undefined ? s.waiting : undefined}>
        {unfinished && !again ? <CarryOn unfinished={unfinished} onAgain={() => setAgain(true)} /> : <Hero {...hero} />}
      </div>
    </>
  );
}

function CarryOn({ unfinished: { book, done, parts, next, begun, can, words }, onAgain }: { unfinished: Unfinished; onAgain: () => void }) {
  const { wide, ...binding } = bindingOf(book.id);
  const sample = book.sourceType === "sample";
  return (
    <section className={s.carry}>
      <Link href={`/read/${book.id}`} className={s.book} tabIndex={-1} aria-hidden="true" style={{ "--wide": wide } as CSSProperties}>
        <Volume {...binding} bookId={sample ? book.id : null} title={twoLines(book.title)} author={book.author ?? ""} lang={book.language} weave={weave.src} />
      </Link>
      <div className={s.words}>
        <h1 lang={book.language}>{book.title}</h1>
        {can > 0 && <p>You can now explain {can} {can === 1 ? "idea" : "ideas"} from this chapter.</p>}
        {words && <blockquote>“{words}”</blockquote>}
        {next && <p>{begun ? "Next:" : "First:"} <span lang={book.language}>{next}</span></p>}
        <div className={s.parts} aria-hidden="true">{Array.from({ length: parts }, (_, i) => <i key={i} data-done={i < done} />)}</div>
        <div className={s.actions}>
          <Link className="press" href={`/read/${book.id}`}>{begun ? "Carry on" : "Start reading"}</Link>
          <a className="link" href="#chapters">Choose another</a>
          <button type="button" className="link" onClick={onAgain}>Try the short page</button>
        </div>
      </div>
    </section>
  );
}
