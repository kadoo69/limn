"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Plan } from "@/lib/citadel/types";
import { copyText } from "@/lib/client/reader";
import { readShelf } from "@/lib/client/storage";
import { togetherOf, waitingIn, type Waiting } from "@/lib/client/together";
import { Cover, twoLines } from "../Cover";
import weave from "../weave.webp";
import s from "./Begin.module.css";
import u from "./together.module.css";
import { FirstName, invitationTo } from "./TogetherSheet";
import { togetherWords } from "./words";

const t = togetherWords("en");
export interface Choice { id: string; title: string; author: string; language: string; minutes: number; plan: Plan }

const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** Pick a book, say your name, send the link, open the book. */
export function Begin({ books }: { books: Choice[] }) {
  const [picked, setPicked] = useState(books[0]);
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [ownTitles, setOwnTitles] = useState<Map<string, string>>(() => new Map());
  useEffect(() => {
    let left = false;
    const own = readShelf();
    const ids = [...books.map((b) => b.id), ...own.map((b) => b.id)];
    const titles = new Map(own.map((b) => [b.id, b.title]));
    void Promise.all(ids.map((id) => waitingIn(id))).then((found) => {
      if (left) return;
      setOwnTitles(titles);
      setWaiting(found.filter((w) => w !== null));
    });
    return () => {
      left = true;
    };
  }, [books]);
  return (
    <div className={s.begin}>
      {waiting.map((w) => (
        <Link key={w.bookId} className={s.waits} href={`/read/${w.bookId}?on`}>
          <span>{listed(w.names)} left you {w.count === 1 ? "a note" : `${w.count} notes`} in {books.find((b) => b.id === w.bookId)?.title ?? ownTitles.get(w.bookId)}.</span> <b>Read on</b>
        </Link>
      ))}
      <fieldset className={s.pick}>
        <legend>Pick a book</legend>
        <div data-tour="pick">
          {books.map((b) => (
            <label key={b.id} title={`${b.title}, ${b.author}`}>
              <input type="radio" name="book" checked={b.id === picked.id} onChange={() => setPicked(b)} aria-label={`${b.title}, ${b.author}`} />
              <Cover bookId={b.id} title={twoLines(b.title)} author={b.author} lang={b.language} weave={weave.src} />
            </label>
          ))}
        </div>
      </fieldset>
      <p className={s.picked}><strong lang={picked.language}>{picked.title}</strong> <span><span lang={picked.language}>{picked.author}</span>, about {picked.minutes} minutes</span></p>
      <Send key={picked.id} book={picked} />
    </div>
  );
}

function Send({ book }: { book: Choice }) {
  const store = useMemo(() => togetherOf(book.plan), [book]);
  const { id, phase, mates } = useSyncExternalStore(store.subscribe, store.get, store.getOnServer);
  const [copied, setCopied] = useState(false);
  const href = `/read/${book.id}?start`;
  if (id === null || phase === "gone") {
    return (
      <div className={s.send} data-tour="send">
        <FirstName action={t.getLink} busy={t.making} words={t} onName={(name) => store.start(name)} focus={false} />
        {book.id === "seneca-shortness-of-life" && <Link className="link" data-tour="try" href="/read/seneca-shortness-of-life?at=long-enough-if-used&example">{t.tryIt}</Link>}
      </div>
    );
  }
  const link = invitationTo(book.id, id);
  const open = <Link className={copied || mates.length > 0 ? "press" : "link"} href={href}>Open the book</Link>;
  return (
    <div className={s.send}>
      <p role="status">{copied ? "Send it to your friend, and go in. You each read at your own pace." : t.sendTitle + "."}</p>
      <div className={u.name} data-tour="link">
        <input readOnly value={link} aria-label={t.link} onFocus={(e) => e.target.select()} />
        <button type="button" className={copied || mates.length > 0 ? s.quiet : "press"} onClick={() => void copyText(link).then((ok) => ok && setCopied(true))}>{copied ? t.copied : t.copy}</button>
      </div>
      {open}
    </div>
  );
}
