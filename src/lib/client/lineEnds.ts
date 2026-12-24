import type { BookGraph } from "@/lib/types";
import { blocksOfNode, type LaidBlock } from "./pageLayout";
import { asStored } from "./typeset";

const flat = (text: string) => asStored(text).replace(/\s+/g, " ").trim();

/** For each idea printed in these blocks, the sentence its line ends in. Reading that far is reading the line. */
export function lineEnds(book: BookGraph, blocks: LaidBlock[]): Map<string, string[]> {
  const ends = new Map<string, string[]>();
  for (const node of book.nodes) {
    // The line may stop partway through its last sentence, so the start of a sentence is enough.
    const line = flat(node.verbatimPassage);
    const last = (blocksOfNode(book, blocks, node) ?? [])
      .flatMap((i) => blocks[i]?.rows.flat() ?? [])
      .flatMap((cell) => cell.sentences.flatMap((s, i) => {
        const one = flat(s);
        return one.length > 1 && (line.includes(one.slice(0, 24)) || one.includes(line)) ? [`${cell.key}/${i}`] : [];
      }))
      .at(-1);
    if (last) ends.set(last, [...(ends.get(last) ?? []), node.id]);
  }
  return ends;
}
