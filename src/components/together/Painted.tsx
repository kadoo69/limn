import { runsOf, type Drawn } from "@/lib/client/ahead";
import { typeset } from "@/lib/client/typeset";
import type { TogetherWords } from "./words";

/** The words of a sentence, cut where a highlight begins or ends. Printed quotes keep their count, so the cuts still fit. from: where the sentence begins in its cell. */
export function Painted({ sentence, from, marks, words: t }: { sentence: string; from: number; marks: Drawn[] | undefined; words: TogetherWords }) {
  const printed = typeset(sentence);
  if (!marks) return printed;
  return runsOf(sentence.length, from, marks).map(({ start, end, marks: here, first, last }) => {
    const words = printed.slice(start, end);
    if (here.length === 0) return words;
    return (
      <mark
        key={start} data-highlights={here.map((h) => h.id).join(" ")} data-who={here[0].tint % 4} data-also={here[1] ? here[1].tint % 4 : undefined} data-begins={first} data-stops={last}
        title={here.map((h) => (h.name === null ? t.yours : t.whose(h.name))).join(", ")}
      >{words}</mark>
    );
  });
}
