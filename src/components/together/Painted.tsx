import { Fragment } from "react";
import { runsOf, type Drawn } from "@/lib/client/ahead";
import { cutAtWords, type Placed } from "@/lib/client/hardWords";
import { typeset } from "@/lib/client/typeset";
import type { TogetherWords } from "./words";

const NO_MARKS: Drawn[] = [];

interface Props {
  sentence: string;
  /** Where the sentence begins in its cell. */
  from: number;
  marks: Drawn[] | undefined;
  hard?: Placed[];
  words: TogetherWords;
}

/** The words of a sentence, cut where a highlight or a hard word begins or ends. Printed quotes keep their count, so the cuts still fit. */
export function Painted({ sentence, from, marks, hard, words: t }: Props) {
  const printed = typeset(sentence);
  if (!marks && !hard) return printed;
  const to = from + sentence.length;
  const set = (start: number, end: number) => {
    const inside = hard?.filter((h) => h.start < from + end && h.end > from + start);
    if (!inside?.length) return printed.slice(start, end);
    return cutAtWords(from + start, Math.min(from + end, to), inside).map(({ start: a, end: b, word }) => {
      const words = printed.slice(a - from, b - from);
      return word ? <dfn key={a} data-word={word.term}>{words}</dfn> : words;
    });
  };
  return runsOf(sentence.length, from, marks ?? NO_MARKS).map(({ start, end, marks: here, first, last }) => {
    if (here.length === 0) return <Fragment key={start}>{set(start, end)}</Fragment>;
    return (
      <mark
        key={start} data-highlights={here.map((h) => h.id).join(" ")} data-who={here[0].tint % 4} data-also={here[1] ? here[1].tint % 4 : undefined} data-fresh={here[0].fresh || undefined} data-begins={first} data-stops={last}
        title={here.map((h) => (h.name === null ? t.yours : t.whose(h.name))).join(", ")}
      >{set(start, end)}</mark>
    );
  });
}
