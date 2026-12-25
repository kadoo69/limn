import type { Part } from "@/lib/client/sittings";
import { TINTS } from "@/lib/client/stickies";
import notes from "../notes/Notes.module.css";
import type { CompanyState } from "./company";
import { Cover } from "./FriendNote";
import s from "./together.module.css";
import type { TogetherWords } from "./words";

/** A friend's folded note, looking out from the part that comes next. */
export function Waiting({ next, shared, words: t, onOpen }: { next: Part; shared: CompanyState; words: TogetherWords; onOpen: () => void }) {
  const inside = next.blocks.flatMap((b) => b.rows.flat().flatMap((c) => c.sentences.map((_, i) => `${c.key}/${i}`)));
  const [first] = shared.mates
    .flatMap((mate) => mate.notes.filter((n) => !shared.opened.includes(n.id) && inside.includes(n.at)).map((note) => ({ mate, note })))
    .sort((a, b) => inside.indexOf(a.note.at) - inside.indexOf(b.note.at));
  if (!first) return null;
  const { mate, note } = first;
  return (
    <button type="button" className={`${notes.slip} ${s.waiting}`} data-tint={TINTS[note.tint] ?? TINTS[0]} onClick={onOpen}>
      <i className={notes.shadow} />
      <Cover tint={mate.tint} title={t.inNext(mate.name)} how={t.opensThere} />
    </button>
  );
}
