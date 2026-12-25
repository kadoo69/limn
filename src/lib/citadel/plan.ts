import { topicsOf } from "@/lib/graph/topics";
import type { BookGraph } from "@/lib/types";
import type { Plan, PlanTower } from "./types";

/**
 * The place, worked out from the book and nothing else, so the same book always gives the same citadel.
 * One tower for each part and one room for each idea. A stair stands only where the book joins two ideas.
 */
export function planOf(book: BookGraph, between: { from: string; to: string }[] = book.edges): Plan {
  const titles = new Map(book.nodes.map((n) => [n.id, n.title]));
  const placed = new Set<string>();
  const place = (nodeId: string) => {
    if (placed.has(nodeId)) return [];
    placed.add(nodeId);
    return [{ nodeId, title: titles.get(nodeId) ?? "" }];
  };

  const topics = topicsOf(book);
  const story = book.kind === "story";
  const towers = topics.map((t, i): PlanTower => ({
    topicId: t.id, title: t.title, rooms: t.nodeIds.flatMap(place), ...(story && !t.fromBook && { unread: book.language === "hi-IN" ? `भाग ${i + 1}` : `Part ${i + 1}` }),
  }));

  // An idea that no part claims goes on top of the part it is printed in, where it moves nothing below it.
  for (const { id, pageNumber } of book.nodes) {
    if (placed.has(id)) continue;
    const at = pageNumber === null ? topics.length - 1 : topics.findLastIndex((t) => t.page <= pageNumber);
    towers[Math.max(0, at)].rooms.push(...place(id));
  }

  const joined = new Set<string>();
  const joins = between.flatMap(({ from, to }) => {
    const pair = JSON.stringify([from, to].sort());
    if (from === to || !placed.has(from) || !placed.has(to) || joined.has(pair)) return [];
    joined.add(pair);
    return [{ from, to }];
  });
  return { bookId: book.id, ...(story && { kind: "story" as const }), towers: towers.filter((t) => t.rooms.length > 0), joins };
}
