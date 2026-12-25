"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Citadel } from "@/components/citadel/Citadel";
import type { PalaceBook } from "@/lib/citadel/book";
import type { Invitation } from "@/lib/citadel/types";
import { citadelOf, joinSharedBook, lookInside } from "@/lib/client/citadel";
import { ownPalaceBook } from "@/lib/client/furnish";
import { readBook, readShelf } from "@/lib/client/storage";
import { readSharedLink } from "@/lib/client/togetherKept";
import { NameForm } from "./NameForm";
import s from "./palace.module.css";
import { Told } from "./Told";
import { bookPath, cityPath } from "./way";
import { unlit } from "./views";
import { tell } from "./words";

/** Where a friend's link leads: the book they are reading, and one question. */
export function Joining({ shelf, id }: { shelf: PalaceBook[]; id: string }) {
  const [found, setFound] = useState<Invitation | string | null>(null);
  const [localId] = useState(() => readShelf().find((entry) => readSharedLink(entry.id)?.id === id)?.id ?? null);
  useEffect(() => {
    if (localId) {
      history.replaceState({}, "", bookPath(false, localId));
      return;
    }
    let left = false;
    void lookInside(id).then((invitation) => { if (!left) setFound(invitation); });
    return () => { left = true; };
  }, [id, localId]);
  if (localId) return null;
  const invitation = typeof found === "string" ? null : found;
  const fromShelf = shelf.find((b) => b.plan.bookId === invitation?.bookId);
  const fromOwn = !fromShelf && invitation ? readBook(invitation.bookId) : null;
  const book = fromShelf ?? (fromOwn ? ownPalaceBook(fromOwn) : undefined);
  if (invitation && !book && invitation.bookId.startsWith("shared-")) {
    return <div className={s.near}><SharedJoin id={id} invitation={invitation} /></div>;
  }
  if (!invitation || !book) {
    return (
      <div className={s.near}>
        <div className={s.closed}><h1 role="status">{typeof found === "string" ? found : tell.opening}</h1>{found !== null && <Link className="link onward" href={cityPath(false)}>{tell.exampleOut}</Link>}</div>
      </div>
    );
  }
  return <div className={s.near}><Invited book={book} invitation={invitation} id={id} /></div>;
}

/** Joins a shared brought book from a palace link, fetches the book with the member key and keeps it on the shelf. */
function SharedJoin({ id, invitation: { bookId, names, full, title } }: { id: string; invitation: Invitation }) {
  const secret = useRef<string | null>(null);
  return (
    <Told title={tell.invited(names, title ?? tell.thisBook)}>
      <p className={s.how}>{full ? tell.full : <>{tell.inviteHow} {tell.shared}</>}</p>
      {full
        ? <div className={s.ways}><Link className="link onward" href={cityPath(false)}>{tell.exampleOut}</Link></div>
        : (
          <NameForm
            action={tell.comeIn}
            onName={async (name) => {
              const joined = await joinSharedBook(id, bookId, name, secret);
              if (typeof joined === "string") return joined;
              history.replaceState({}, "", bookPath(false, joined.book.id));
              return null;
            }}
          />
        )}
    </Told>
  );
}

function Invited({ book, invitation: { names, full }, id }: { book: PalaceBook; invitation: Invitation; id: string }) {
  const store = citadelOf(book.plan);
  const [{ scene, shared }] = useState(store.get);
  const inside = shared?.id === id;
  const goThere = () => history.replaceState({}, "", bookPath(false, book.plan.bookId));
  useEffect(() => { if (inside) history.replaceState({}, "", bookPath(false, book.plan.bookId)); }, [inside, book]);
  if (inside) return null;
  return (
    <Citadel citadel={unlit(scene)} chosen={null} onRoom={() => {}} hush bare>
      <Told title={tell.invited(names, book.title)}>
        <p className={s.how}>{full ? tell.full : <>{tell.inviteHow} {tell.shared}</>}</p>
        {full
          ? <div className={s.ways}><Link className="link onward" href={`/read/${book.plan.bookId}`}>{tell.readOn}</Link></div>
          : <NameForm action={tell.comeIn} onName={async (name) => { const problem = await store.join(id, name); if (problem === null) goThere(); return problem; }} />}
      </Told>
    </Citadel>
  );
}
