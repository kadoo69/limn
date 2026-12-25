import type { Part } from "@/lib/client/sittings";
import { TINTS } from "@/lib/client/stickies";
import notes from "../notes/Notes.module.css";
import type { CompanyState } from "./company";
import { Cover } from "./FriendNote";
import s from "./together.module.css";
import type { TogetherWords } from "./words";

/** The first folded note in a part, and whose it is. One that has only just come is left out, so the end of a page does not change while it is read. */
export function firstWaiting(part: Part, shared: CompanyState) {
  const inside = part.blocks.flatMap((b) => b.rows.flat().flatMap((c) => c.sentences.map((_, i) => `${c.key}/${i}`)));
  const [first] = shared.mates
    .flatMap((mate) => mate.notes.filter((n) => !shared.opened.includes(n.id) && !shared.landed.includes(n.id) && inside.includes(n.at)).map((note) => ({ mate, note })))
    .sort((a, b) => inside.indexOf(a.note.at) - inside.indexOf(b.note.at));
  return first ?? null;
}

/** A friend's folded note, looking out from the part that comes next. */
export function Waiting({ first, words: t, onOpen }: { first: NonNullable<ReturnType<typeof firstWaiting>>; words: TogetherWords; onOpen: () => void }) {
  const { mate, note } = first;
  return (
    <button type="button" className={`${notes.slip} ${s.waiting}`} data-tint={TINTS[note.tint] ?? TINTS[0]} onClick={onOpen}>
      <i className={notes.shadow} />
      <Cover tint={mate.tint} title={t.inNext(mate.name)} how={t.opensThere} />
    </button>
  );
}
