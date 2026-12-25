import type { CSSProperties } from "react";
import type { LastRead } from "@/lib/client/lastRead";
import { readShelf } from "@/lib/client/storage";
import { OwnCover } from "../add/OwnCover";
import { clothOf, Cover, twoLines } from "../Cover";
import weave from "../weave.webp";
import s from "./Desk.module.css";

/** The reader's own book, standing on the desk where they left it, with the ribbon still in it. */
export default function DeskBook({ last }: { last: LastRead }) {
  const own = last.bookId.startsWith("own-");
  return (
    <span className={s.top}><span className={s.kept} style={{ "--deep": clothOf(last.bookId).deep } as CSSProperties}>
      <i />
      <span>
        {own
          ? <OwnCover title={last.title} lang={last.lang} rows={readShelf().find((b) => b.id === last.bookId)?.cover ?? []} />
          : <Cover bookId={last.bookId} title={twoLines(last.title)} author={last.author} lang={last.lang} weave={weave.src} />}
      </span>
      <b />
    </span></span>
  );
}
