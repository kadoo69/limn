"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Citadel } from "@/components/citadel/Citadel";
import type { PalaceBook } from "@/lib/citadel/book";
import type { Invitation } from "@/lib/citadel/types";
import { citadelOf, lookInside } from "@/lib/client/citadel";
import { NameForm } from "./NameForm";
import s from "./palace.module.css";
import { Told } from "./Told";
import { bookPath, cityPath } from "./way";
import { unlit } from "./views";
import { tell } from "./words";

/** Where a friend's link leads: the book they are reading, and one question. */
export function Joining({ shelf, id }: { shelf: PalaceBook[]; id: string }) {
  const [found, setFound] = useState<Invitation | string | null>(null);
  useEffect(() => {
    let left = false;
    void lookInside(id).then((invitation) => { if (!left) setFound(invitation); });
    return () => { left = true; };
  }, [id]);
  const invitation = typeof found === "string" ? null : found;
  const book = shelf.find((b) => b.plan.bookId === invitation?.bookId);
  if (!invitation || !book) {
    return (
      <div className={s.near}>
        <div className={s.closed}><h1 role="status">{typeof found === "string" ? found : tell.opening}</h1>{found !== null && <Link className="link onward" href={cityPath(false)}>{tell.exampleOut}</Link>}</div>
      </div>
    );
  }
  return <div className={s.near}><Invited book={book} invitation={invitation} id={id} /></div>;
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
