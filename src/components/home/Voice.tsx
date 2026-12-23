"use client";

import { useState } from "react";
import { typeset } from "@/lib/client/typeset";
import type { BookGraph } from "@/lib/types";
import { Leaf } from "./Leaf";
import s from "./Voice.module.css";

interface Ask { say: string; lang: string; does: string; page: number; body: string; hindi?: string }

const opening = (book: BookGraph, page: number, words = 104) => `${book.pages.find((p) => p.page === page)?.text.replace(/\s+/g, " ").split(" ").slice(0, words).join(" ")} …`;

/** Say what you want and the book does it. Here each phrase is a button, so it can be tried without a microphone. */
export function Voice({ book }: { book: BookGraph }) {
  const line = book.nodes.find((n) => n.id === "self-interest");
  const root = book.nodes.find((n) => n.id === "propensity");
  const [asks] = useState<Ask[]>(() => [
    { say: "page 3 kholo", lang: "hi-Latn", does: "The book turns to page 3.", page: 3, body: opening(book, 3) },
    { say: "what comes before this?", lang: "en", does: "It opens the idea this one rests on.", page: root?.pageNumber ?? 6, body: root?.verbatimPassage ?? "" },
    { say: "isko Hindi mein dikhao", lang: "hi-Latn", does: "The line stays, and Hindi appears under it.", page: line?.pageNumber ?? 8, body: line?.verbatimPassage ?? "", hindi: "हमें अपना भोजन कसाई, शराब बनाने वाले या नानबाई की दया से नहीं मिलता, बल्कि इसलिए कि वे अपना हित देखते हैं।" },
  ]);
  const [at, setAt] = useState(0);
  const now = asks[at];
  return (
    <section className={s.voice}>
      <Leaf key={at} bookId={book.id} folio={now.page}>
        <p className={now.body.length < 260 ? s.large : undefined}>{typeset(now.body)}</p>
        {now.hindi && <p className={s.hindi} lang="hi">{now.hindi}</p>}
      </Leaf>
      <div>
        <h2>Or just ask the book.</h2>
        <ul>
          {asks.map((ask, i) => (
            <li key={ask.say}><button type="button" aria-pressed={i === at} onClick={() => setAt(i)} lang={ask.lang}>“{ask.say}”</button></li>
          ))}
        </ul>
        <p role="status">{now.does}</p>
        <p>In a chapter you say these out loud. This is an example, so tap one.</p>
      </div>
    </section>
  );
}
