import { topicProgress, topicsOf } from "@/lib/graph/topics";
import type { BookGraph, SessionState, Topic } from "@/lib/types";
import { nodeById } from "./levels";
import { blocksOfNode, layOut, plain, type LaidBlock } from "./pageLayout";

/** One sitting: the stretch of the chapter that one question is about. */
export interface Part { topic: Topic; blocks: LaidBlock[]; minutes: number }

const WORDS_A_MINUTE = 200;
const minutesFor = (blocks: LaidBlock[]) => Math.max(1, Math.round(blocks.reduce((sum, b) => sum + b.words, 0) / WORDS_A_MINUTE));

/** Cuts the chapter into sittings, in book order. Every block is in exactly one, so reading on never repeats a page. */
export function partsOf(book: BookGraph): Part[] {
  const blocks = layOut(book);
  const starts = topicsOf(book).map((topic) => {
    const name = plain(topic.title);
    const heading = blocks.findIndex((b) => b.kind === "heading" && b.page >= topic.page && plain(b.rows[0][0].sentences[0]) === name);
    const places = topic.nodeIds.flatMap((id) => {
      const node = nodeById(book, id);
      return (node && blocksOfNode(book, blocks, node)?.[0]) ?? [];
    });
    const first = heading >= 0 ? heading : places.length > 0 ? Math.min(...places) : -1;
    return { topic, first: first < 0 ? first : headingsBefore(blocks, first) };
  });
  // A part with no place of its own, or one that opens where another does, takes the next free paragraph.
  let taken = -1;
  const cuts = starts.map(({ first }, i) => {
    const last = blocks.length - (starts.length - i);
    taken = i === 0 ? 0 : Math.max(taken + 1, Math.min(first, last));
    return taken;
  });
  return starts.map(({ topic }, i) => {
    const own = blocks.slice(cuts[i], cuts[i + 1] ?? blocks.length);
    return { topic, blocks: own, minutes: minutesFor(own) };
  });
}

/** Which part each idea is printed in, worked out once for a set of parts and forgotten with it. */
const printedIn = new WeakMap<Part[], Map<string, Part | null>>();

/** The part an idea is printed in, which is not always the part that asks about it. */
export function partOfNode(book: BookGraph, parts: Part[], nodeId: string): Part | null {
  const known = printedIn.get(parts) ?? new Map<string, Part | null>();
  printedIn.set(parts, known);
  const before = known.get(nodeId);
  if (before !== undefined) return before;
  const node = nodeById(book, nodeId);
  const part = (node && parts.find((p) => blocksOfNode(book, p.blocks, node))) ?? null;
  known.set(nodeId, part);
  return part;
}

/** Headings right above a part belong to it, not to the end of the part before. */
function headingsBefore(blocks: LaidBlock[], index: number): number {
  let at = index;
  while (at > 0 && blocks[at - 1].kind === "heading") at -= 1;
  return at;
}

export function topicOfNode(book: BookGraph, nodeId: string): Topic | null {
  return topicsOf(book).find((t) => t.nodeIds.includes(nodeId)) ?? null;
}

const begun = (book: BookGraph, session: SessionState | null, topic: Topic) => {
  if (!session) return false;
  const { covered, touched, disputed } = topicProgress(book, session, topic.id);
  return covered + touched + disputed > 0;
};

/** The next part to read: the first one after `after` that has not been said back, or the first one anywhere. */
export function nextPart(book: BookGraph, parts: Part[], session: SessionState | null, after: string | null): Part | null {
  const from = parts.findIndex((p) => p.topic.id === after) + 1;
  const waiting = (p: Part) => p.topic.id !== after && !begun(book, session, p.topic);
  return parts.slice(from).find(waiting) ?? parts.find(waiting) ?? null;
}
