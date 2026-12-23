"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { SOAKED } from "@/lib/client/levels";
import { dropBook, readBook, readSession, shelfStore, type ShelfEntry } from "@/lib/client/storage";
import { decodeState } from "@/lib/export/markdown";
import { OwnCover } from "./OwnCover";
import s from "./add.module.css";

const NO_ROWS: number[][] = [];

/** The chapters this browser holds. It opens for tidying by itself when there is no room for the next one. */
export function OwnShelf({ crowded }: { crowded: boolean }) {
  const books = useSyncExternalStore(shelfStore.subscribe, shelfStore.get, shelfStore.none);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [tidying, setTidying] = useState(false);
  if (books.length === 0) return null;
  const remove = tidying || crowded;
  return (
    <section className={s.own} aria-labelledby="own-title">
      <header>
        <h3 id="own-title">Your chapters</h3>
        <button type="button" className={`link ${s.link}`} aria-pressed={remove} onClick={() => setTidying(!tidying)}>{tidying ? "Done" : "Tidy up"}</button>
      </header>
      <ul>
        {books.map((book) => (
          <li key={book.id}>
            <Link href={`/read/${book.id}`}>
              <OwnCover title={book.title} rows={book.cover ?? NO_ROWS} />
            </Link>
            <Gained book={book} />
            {remove && leaving !== book.id && <button type="button" className={`link ${s.link}`} aria-label={`Remove ${book.title}`} onClick={() => setLeaving(book.id)}>Remove</button>}
            {remove && leaving === book.id && (
              <p className={s.sure}>
                What you said about it goes too.
                <button type="button" className={`link ${s.link}`} onClick={() => dropBook(book.id)}>Remove it</button>
                <button type="button" className={`link ${s.link}`} onClick={() => setLeaving(null)}>Keep it</button>
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What the reader can now explain, once they have. Before that, what is waiting for them. */
function Gained({ book }: { book: ShelfEntry }) {
  const kept = useSyncExternalStore(shelfStore.subscribe, () => readSession(book.id), () => null);
  const known = useMemo(() => {
    const whole = kept ? readBook(book.id) : null;
    const session = kept && whole ? decodeState(kept, whole) : null;
    return session ? Object.values(session.beliefs).filter((b) => b.level >= SOAKED).length : 0;
  }, [kept, book.id]);
  if (known > 0) return <p className={s.small}>You can explain {known} of its {book.ideas} ideas</p>;
  return <p className={s.small}>{book.questions ? `${book.questions} ${book.questions === 1 ? "question" : "questions"}` : `${book.ideas} ideas`}</p>;
}
