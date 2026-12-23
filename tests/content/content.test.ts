import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { BookGraph } from "../../src/lib/types";
import { ANSWERS, CHEAT_PROBES } from "../../eval/dataset";

const IDS = ["william-james-habit", "adam-smith-division-of-labour", "premchand-sahitya-ka-uddeshya"];
const read = (name: string) => JSON.parse(readFileSync(new URL(`../../data/samples/${name}.json`, import.meta.url), "utf8"));
const books = new Map(IDS.map((id) => [id, read(id) as BookGraph]));
const wordCount = (s: string) => s.trim().split(/\s+/).length;

describe.each(IDS)("%s", (id) => {
  const book = books.get(id)!;

  it("has exact passages, filled fields and short questions", () => {
    expect(book.nodes.length).toBeGreaterThanOrEqual(12);
    expect(book.nodes.length).toBeLessThanOrEqual(16);
    expect(new Set(book.nodes.map((n) => n.id)).size).toBe(book.nodes.length);
    for (const n of book.nodes) {
      expect(book.pages.find((p) => p.page === n.pageNumber)?.text, n.id).toContain(n.verbatimPassage);
      expect(n.verbatimPassage.length, n.id).toBeGreaterThanOrEqual(25);
      expect(wordCount(n.title), n.id).toBeGreaterThanOrEqual(2);
      expect(wordCount(n.title), n.id).toBeLessThanOrEqual(5);
      for (const text of [n.summary, n.keyMechanism, n.commonMisconception]) expect(text, n.id).not.toBe("");
      for (const q of Object.values(n.questions)) {
        expect(q, n.id).not.toBe("");
        expect(wordCount(q), q).toBeLessThanOrEqual(25);
      }
    }
  });

  it("is acyclic and at least four prerequisites deep", () => {
    const depth = new Map<string, number>();
    const visit = (node: string, seen: string[]): number => {
      expect(seen, "cycle").not.toContain(node);
      const parents = book.edges.filter((e) => e.to === node).map((e) => e.from);
      const d = depth.get(node) ?? Math.max(0, ...parents.map((p) => visit(p, [...seen, node]) + 1));
      depth.set(node, d);
      return d;
    };
    const ids = new Set(book.nodes.map((n) => n.id));
    for (const e of book.edges) expect(ids.has(e.from) && ids.has(e.to), `${e.from} -> ${e.to}`).toBe(true);
    for (const n of book.nodes) expect(n.depth, n.id).toBe(visit(n.id, []));
    expect(Math.max(...depth.values())).toBeGreaterThanOrEqual(4);
  });

  it("puts every idea in one topic of three to six points, asked without naming them", () => {
    const topics = book.topics ?? [];
    expect(topics.length).toBeGreaterThanOrEqual(3);
    expect(topics.length).toBeLessThanOrEqual(5);
    expect(topics.flatMap((t) => t.nodeIds).sort()).toEqual(book.nodes.map((n) => n.id).sort());
    expect(topics.map((t) => t.page)).toEqual(topics.map((t) => t.page).sort((a, b) => a - b));
    for (const t of topics) {
      expect(t.nodeIds.length, t.id).toBeGreaterThanOrEqual(3);
      expect(t.nodeIds.length, t.id).toBeLessThanOrEqual(6);
      const points = t.nodeIds.map((nodeId) => book.nodes.find((n) => n.id === nodeId)!);
      expect(t.page, t.id).toBe(points[0].pageNumber);
      for (const n of points) expect(t.question.toLowerCase(), n.id).not.toContain(n.title.toLowerCase());
    }
  });
});

it("points every eval item and example at a real idea", () => {
  const examples = Object.entries(read("examples") as Record<string, { nodeId: string }[]>).flatMap(([bookId, list]) =>
    list.map((e) => ({ bookId, nodeId: e.nodeId })),
  );
  expect(ANSWERS).toHaveLength(30);
  expect(CHEAT_PROBES).toHaveLength(6);
  expect(examples).toHaveLength(18);
  for (const item of [...ANSWERS, ...CHEAT_PROBES, ...examples]) {
    expect(books.get(item.bookId)?.nodes.map((n) => n.id), `${item.bookId} ${item.nodeId}`).toContain(item.nodeId);
  }
});
