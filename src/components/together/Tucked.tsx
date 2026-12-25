import s from "./together.module.css";
import type { Left } from "./useStill";
import type { TogetherWords } from "./words";

/** A note that came while its paragraph was being read: a folded corner of paper at the edge, out of the way of the text. It opens when it is pressed. */
export function Tucked({ left: { note, mate }, nth, words: t, onOpen }: { left: Left; /** How many lie under it already. */ nth: number; words: TogetherWords; onOpen: (id: string) => void }) {
  const open = (byKey: boolean) => {
    onOpen(note.id);
    // The corner is gone once the note lies there, so the keyboard goes on inside the note.
    if (byKey) requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-note="${note.id}"] button`)?.focus({ preventScroll: true })));
  };
  return <button type="button" className={s.tucked} data-who={mate.tint % 4} data-keep-pen style={{ marginTop: `calc(-2.5em - ${nth * 26}px)` }} aria-label={t.leftYou(mate.name)} title={t.leftYou(mate.name)} lang={t.lang} onClick={(e) => open(e.detail === 0)} />;
}
