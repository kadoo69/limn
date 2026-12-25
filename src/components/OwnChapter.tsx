"use client";

import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { browser } from "react-dom";
import { CITADEL_ID, type Invitation } from "@/lib/citadel/types";
import { joinSharedBook, lookInside } from "@/lib/client/citadel";
import { furnishOnce } from "@/lib/client/furnish";
import { readBook, readShelf } from "@/lib/client/storage";
import { readSharedLink } from "@/lib/client/togetherKept";
import type { BookGraph } from "@/lib/types";
import { ReaderScreen } from "./ReaderScreen";
import s from "./together/together.module.css";
import { FirstName } from "./together/TogetherSheet";
import { togetherWords } from "./together/words";

function loadInitial(bookId: string): { book: BookGraph | null; invite: string | null } {
  const direct = readBook(bookId);
  if (direct) return { book: direct, invite: null };
  const link = new URLSearchParams(location.search).get("with");
  if (!bookId.startsWith("shared-") || !link || !CITADEL_ID.test(link)) return { book: null, invite: null };
  // If the owner opens their own shared link, reopen their original copy instead of duplicating it.
  const mine = readShelf().find((entry) => readSharedLink(entry.id)?.id === link);
  const owned = mine ? readBook(mine.id) : null;
  if (owned) return { book: owned, invite: null };
  return { book: null, invite: link };
}

/** Added chapters live only in this browser, so the server cannot render them. */
export function OwnChapter({ bookId }: { bookId: string }) {
  use(browser("Added chapters are kept in localStorage."));
  const [initial] = useState(() => loadInitial(bookId));
  const [book, setBook] = useState<BookGraph | null>(initial.book);
  const [arrived, setArrived] = useState(false);

  // If the owner opened their own shared link, point the address back to their copy.
  useEffect(() => {
    if (book && book.id !== bookId) {
      history.replaceState(history.state, "", `/read/${encodeURIComponent(book.id)}`);
    }
  }, [book, bookId]);

  // The palace of this chapter is furnished while the reader is already reading.
  useEffect(() => {
    if (!book) return;
    const later = setTimeout(() => void furnishOnce(book), 4_000);
    return () => clearTimeout(later);
  }, [book]);

  if (book) return <ReaderScreen key={book.id} book={book} arrived={arrived} />;
  if (initial.invite) {
    return (
      <SharedInvite
        bookId={bookId}
        citadelId={initial.invite}
        onJoined={(joined) => {
          history.replaceState(history.state, "", location.pathname);
          setArrived(true);
          setBook(joined);
        }}
      />
    );
  }
  return (
    <main className="center-note">
      <h1>This chapter is not on this device</h1>
      <p>Added chapters stay in the browser where they were added.</p>
      <Link className="link onward" href="/">Choose a chapter</Link>
    </main>
  );
}

/** Lets a friend come in to a shared brought book, fetches it with their key, and keeps it on their shelf. */
function SharedInvite({ bookId, citadelId, onJoined }: { bookId: string; citadelId: string; onJoined: (book: BookGraph) => void }) {
  const [found, setFound] = useState<Invitation | string | null>(null);
  const card = useRef<HTMLDialogElement>(null);
  const secret = useRef<string | null>(null);

  useEffect(() => {
    let left = false;
    void lookInside(citadelId).then((invitation) => !left && setFound(invitation));
    return () => {
      left = true;
    };
  }, [citadelId]);

  useEffect(() => {
    const dialog = card.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const invitation = typeof found === "string" ? null : found;
  const t = togetherWords(invitation?.title && /[\u0900-\u097F]/.test(invitation.title) ? "hi" : "en");
  const wrong = typeof found === "string" ? found : invitation && invitation.bookId !== bookId ? t.gone : null;

  return (
    <dialog className={s.invited} ref={card} onCancel={(e) => e.preventDefault()} lang={t.lang}>
      <div className={s.told}>
        <h2 role="status">{wrong ?? (invitation ? t.invited(invitation.names, invitation.title ?? t.thisBook) : t.opening)}</h2>
        {invitation && !wrong && (invitation.full ? <p>{t.full}</p> : (
          <>
            <p>{t.startHow}</p>
            <FirstName
              action={t.comeIn}
              busy={t.coming}
              words={t}
              onName={async (name) => {
                const joined = await joinSharedBook(citadelId, bookId, name, secret);
                if (typeof joined === "string") return joined;
                onJoined(joined.book);
                return null;
              }}
            />
          </>
        ))}
        <Link className="link" href="/">Choose a chapter</Link>
      </div>
    </dialog>
  );
}
