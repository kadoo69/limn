import type { BookGraph, KnowMark, KnowResponse } from "@/lib/types";
import { nodeById } from "./levels";
import { blocksOfNode, type LaidBlock } from "./pageLayout";

export type Marks = KnowResponse["marks"];
/** What the reader said they know, and what the chapter made of it. */
export interface Known { text: string; marks: Marks }
/** One paragraph's mark, with the idea and the reader's sentence it came from. */
export interface BlockMark { mark: KnowMark; nodeId: string; said?: string }

const KEY = "limn:known:";

export function keepKnown(bookId: string, known: Known) {
  try {
    localStorage.setItem(KEY + bookId, JSON.stringify(known));
  } catch {
    // A private window may refuse. The marks still show until the page is left.
  }
}

export function readKnown(book: BookGraph): Known | null {
  try {
    const known = JSON.parse(localStorage.getItem(KEY + book.id) ?? "null") as Known | null;
    return known && Array.isArray(known.marks) && known.marks.length > 0 && known.marks.every((m) => nodeById(book, m.nodeId)) ? known : null;
  } catch {
    return null;
  }
}

/** A clash outranks something new, and a paragraph is only quiet when everything in it is known. */
const RANK: Record<KnowMark, number> = { against: 2, new: 1, known: 0 };

export function markBlocks(book: BookGraph, blocks: LaidBlock[], marks: Marks): Map<string, BlockMark> {
  const out = new Map<string, BlockMark>();
  for (const { nodeId, mark, said } of marks) {
    const node = nodeById(book, nodeId);
    const place = node && blocksOfNode(book, blocks, node);
    if (!place) continue;
    for (const { key } of blocks.slice(place[0], place[1] + 1)) {
      const now = out.get(key);
      if (!now || RANK[mark] > RANK[now.mark]) out.set(key, { mark, nodeId, said });
    }
  }
  return out;
}
