import { topicProgress, topicsOf } from "@/lib/graph/topics";
import type { BookGraph, SessionState, Topic } from "@/lib/types";
import { nodeById } from "./levels";
import { blocksOfNode, layOut, plain, type LaidBlock } from "./pageLayout";

/** One sitting: the stretch of the chapter that one question is about. */
export interface Part { topic: Topic; blocks: LaidBlock[]; minutes: number }

const WORDS_A_MINUTE = 200;
const minutesFor = (blocks: LaidBlock[]) => Math.max(1, Math.round(blocks.reduce((sum, b) => sum + b.words, 0) / WORDS_A_MINUTE));

/** Cuts the chapter into sittings, in book order. Together they cover every block. */
export function partsOf(book: BookGraph): Part[] {
  const blocks = layOut(book);
  const topics = topicsOf(book);
  const spans = topics.map((topic) => {
    const name = plain(topic.title);
    const heading = blocks.findIndex((b) => b.kind === "heading" && b.page >= topic.page && plain(b.rows[0][0].sentences[0]) === name);
    const places = topic.nodeIds.flatMap((id) => {
      const node = nodeById(book, id);
      const place = node && blocksOfNode(book, blocks, node);
      return place ? [place] : [];
    });
    const first = Math.min(...places.map((p) => p[0]));
    return {
      first: heading >= 0 ? heading : Number.isFinite(first) ? first : -1,
      last: Math.max(-1, ...places.map((p) => p[1])),
    };
  });
  // A paragraph that two parts share is read once, so it is timed once.
  const timed = new Set<LaidBlock>();
  return topics.map((topic, i) => {
    const before = Math.max(-1, ...spans.slice(0, i).map((s) => s.first));
    const start = i === 0 ? 0 : spans[i].first < 0 ? Math.max(0, before) : spans[i].first;
    const next = spans.slice(i + 1).find((s) => s.first > start)?.first ?? blocks.length;
    const own = blocks.slice(headingsBefore(blocks, start), Math.max(next === blocks.length ? next : headingsBefore(blocks, next), spans[i].last + 1, start + 1));
    const fresh = own.filter((block) => !timed.has(block));
    fresh.forEach((block) => timed.add(block));
    return { topic, blocks: own, minutes: minutesFor(fresh) };
  });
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
