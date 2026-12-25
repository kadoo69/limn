import type { Words } from "@/lib/client/words";
import { moveByKey, putBack } from "./carry";
import { BackIcon } from "./icons";
import s from "./Notes.module.css";

/** The glued strip at the top of a note: the place to take hold of it, and once it has been moved the way back. */
export function Grip({ words: t }: { words: Pick<Words, "moveNote" | "putNoteBack"> }) {
  return (
    <>
      <button type="button" className={s.grip} data-grip data-lifts aria-label={t.moveNote} onKeyDown={moveByKey} />
      <button type="button" className={s.home} aria-label={t.putNoteBack} title={t.putNoteBack} onClick={(e) => putBack(e.currentTarget)}><BackIcon /></button>
    </>
  );
}
