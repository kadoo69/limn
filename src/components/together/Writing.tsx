import type { Mate } from "@/lib/together/types";
import notes from "../notes/Notes.module.css";
import s from "./together.module.css";
import { Who } from "./Who";
import type { TogetherWords } from "./words";

/** The sheet a friend is writing on, before it is stuck down. Only where there is a margin: between paragraphs it would push the text away. */
export function Writing({ mate, at, words: t, away }: { mate: Mate; at: string; words: TogetherWords; away: boolean }) {
  return (
    <aside className={`${notes.slip} ${s.pending}`} data-slip data-kind="writing" data-tint="cream" data-at={at} data-away={away} role="status" lang={t.lang}>
      <Who tint={mate.tint}>{t.writing(mate.name)}</Who>
      <Dots />
    </aside>
  );
}

/** A pen that is not still. */
export const Dots = () => <i className={s.dots} aria-hidden="true"><i /><i /><i /></i>;
