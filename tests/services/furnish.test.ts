import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OBJECTS } from "@/components/citadel/objects";
import { POST } from "@/app/api/furnish/route";
import { checkJoins, checkObjects, joinsFor, objectsFor, onlyInOrder, SENSES } from "@/lib/citadel/furnish";
import { resetRateLimits } from "@/lib/server/rateLimit";
import type { BookGraph, FurnishRequest } from "@/lib/types";

const LINES = ["The tide tables were kept by hand for sixty years.", "A small error at the start grows with every mile.", "So the pilots checked the tables before every voyage."];
const HINDI = ["नदी अपना रास्ता खुद बनाती है और किनारे उसका साथ देते हैं।", "बीज को पेड़ बनने में समय लगता है, जल्दी से कुछ नहीं होता।"];

function made(parts: number[], lines = LINES, language: BookGraph["language"] = "en-IN"): BookGraph {
  let k = 0;
  const topics = parts.map((n, t) => ({ id: `t${t}`, title: `Part ${t}`, question: "What?", fromBook: false, page: t + 1, nodeIds: Array.from({ length: n }, (_, i) => `p${t}_${i}`) }));
  const nodes = topics.flatMap((t) => t.nodeIds.map((id) => {
    const line = lines[k++ % lines.length];
    return { id, title: `Idea ${k}`, summary: line, keyMechanism: line, commonMisconception: "", verbatimPassage: line, pageNumber: t.page, grounded: true, depth: 0, questions: { open: "", narrower: "", devil: "", fresh: "" } };
  }));
  return { id: "own-1", title: "Tides", chapter: "Tides", sourceType: "pdf", mapAuthor: "", language, nodes, topics, edges: [], droppedUngroundedCount: 0, pages: topics.map((t) => ({ page: t.page, text: lines.join(" ") })) };
}

describe("the checks on what a palace is furnished with", () => {
  it("knows exactly the objects that can be drawn", () => {
    expect(Object.keys(SENSES).sort()).toEqual(OBJECTS.map((o) => o.id).sort());
    expect(checkObjects([{ id: "a" }, { id: "b" }], [{ id: "a", object: "key" }, { id: "b", object: "dragon" }, { id: "z", object: "bell" }, { id: "b", object: "constructor" }])).toEqual({ a: "key" });
  });

  it("keeps a join only between known ideas, on words that stand on the page, and never in a circle", () => {
    const book = made([3]);
    const [a, b, c] = book.nodes.map((n) => n.id);
    const joins = checkJoins(book, [
      { from: a, to: "nowhere", quote: LINES[0] }, { from: a, to: a, quote: LINES[0] },
      { from: a, to: b, quote: "A small error at the start shrinks with every mile." },
      { from: a, to: b, quote: "error" },
      { from: a, to: b, quote: LINES[1] }, { from: a, to: b, quote: LINES[2] },
      { from: b, to: c, quote: "so the pilots checked the tables before every voyage." },
      { from: c, to: a, quote: LINES[0] },
    ]);
    expect(joins).toEqual([{ from: a, to: b, quote: LINES[1] }, { from: b, to: c, quote: LINES[2] }]);
  });

  it("does not take the order of printing for a join", () => {
    const { nodes } = made([6]);
    const chain = nodes.slice(1).map((n, i) => ({ from: nodes[i].id, to: n.id, quote: LINES[0] }));
    expect(onlyInOrder(nodes, chain)).toBe(true);
    expect(onlyInOrder(nodes, chain.slice(0, 2))).toBe(false);
    expect(onlyInOrder(nodes, [...chain.slice(0, 3), { ...chain[3], to: nodes[5].id }, { ...chain[0], to: nodes[4].id }])).toBe(false);
  });

  it("never has more joins than a sample", () => {
    for (const book of [made([10, 10, 10]), made(Array<number>(36).fill(5))]) {
      const next = book.nodes.slice(1).map((y, i) => ({ from: book.nodes[i].id, to: y.id, quote: LINES[0] }));
      expect(checkJoins(book, next)).toHaveLength(15);
      expect(joinsFor({ ...book, edges: next.map(({ from, to }) => ({ from, to, relation: "requires" })) })).toHaveLength(15);
    }
  });

  it("finds an object for every idea by itself, always the same one, and never the same twice in a part", () => {
    for (const book of [made([2]), made([4, 5, 3], HINDI, "hi-IN"), made([12, 12, 12, 12, 12, 12, 12]), made(Array<number>(36).fill(5))]) {
      const objects = objectsFor(book);
      expect(objects).toEqual(objectsFor(book));
      expect(Object.keys(objects).sort()).toEqual(book.nodes.map((n) => n.id).sort());
      for (const { nodeIds } of book.topics!) expect(new Set(nodeIds.map((id) => objects[id])).size).toBe(nodeIds.length);
      if (book.nodes.length <= 24) expect(new Set(Object.values(objects)).size).toBe(book.nodes.length);
    }
    expect(Object.values(objectsFor(made([2], HINDI, "hi-IN")))).toContain("boat");
  });

  it("leaves a good choice where it is, and gives the second of two the same another one", () => {
    const objects = objectsFor(made([3]), { p0_0: "crown", p0_1: "crown" });
    expect(objects.p0_0).toBe("crown");
    expect(objects.p0_1).not.toBe("crown");
  });
});

describe("/api/furnish", () => {
  const before = process.env.SARVAM_API_KEY;
  const bodyOf = (book: BookGraph): FurnishRequest => ({ title: book.title, language: book.language, pages: book.pages, ideas: book.nodes.map((n) => ({ id: n.id, title: n.title, line: n.verbatimPassage, page: n.pageNumber, part: Number(n.id.slice(1).split("_")[0]) })) });
  const send = (body: unknown) => POST(new Request("http://localhost/api/furnish", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.9" }, body: JSON.stringify(body) }));
  const answer = (content: string) => new Response(JSON.stringify({ id: "1", object: "chat.completion", created: 1, model: "sarvam-105b", choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }], usage: { prompt_tokens: 9, completion_tokens: 9, total_tokens: 18 } }), { status: 200, headers: { "content-type": "application/json" } });
  beforeEach(() => { resetRateLimits(); delete process.env.SARVAM_API_KEY; });
  afterEach(() => { vi.unstubAllGlobals(); if (before === undefined) delete process.env.SARVAM_API_KEY; else process.env.SARVAM_API_KEY = before; });

  it("says so when there is no key, and refuses what is not a chapter", async () => {
    expect((await send(bodyOf(made([3])))).status).toBe(503);
    expect((await send({ ...bodyOf(made([3])), ideas: [] })).status).toBe(400);
  });

  it("gives back only what passes the checks, and nothing may keep it", async () => {
    process.env.SARVAM_API_KEY = "test-key";
    vi.stubGlobal("fetch", vi.fn(async () => answer(JSON.stringify({ objects: [{ id: "p0_0", object: "wheel" }, { id: "p0_1", object: "dragon" }, 7], joins: [{ from: "p0_0", to: "p0_1", quote: LINES[1] }, { from: "p0_1", to: "p0_2", quote: "Nobody ever wrote this sentence anywhere." }] }))));
    const response = await send(bodyOf(made([3])));
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toMatchObject({ objects: { p0_0: "wheel" }, joins: [{ from: "p0_0", to: "p0_1", quote: LINES[1] }] });
  });

  it("asks about a book of 60 pages in a few pieces, and one bad piece does not cost the others", async () => {
    process.env.SARVAM_API_KEY = "test-key";
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(async (_: unknown, init?: RequestInit) => {
      const sent = JSON.parse(JSON.parse(String(init?.body)).messages[1].content) as { ideas: { id: string }[]; source_pages: { text: string }[] };
      expect(sent.source_pages.reduce((n, p) => n + p.text.length, 0)).toBeLessThanOrEqual(24_000);
      return ++calls === 1 ? answer("not json") : answer(JSON.stringify({ objects: [{ id: sent.ideas[0].id, object: "bell" }], joins: [] }));
    }));
    const book = made(Array<number>(60).fill(3));
    const long = { ...book, pages: book.pages.map((p) => ({ ...p, text: `${"Filler words go on. ".repeat(130)}${p.text}` })) };
    const { objects } = await (await send(bodyOf(long))).json();
    // Objects and joins are asked for apart, for each of the four pieces.
    expect(calls).toBe(8);
    expect(Object.keys(objects)).toHaveLength(3);
  });
});
