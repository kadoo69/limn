import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isDue, lightOf, recall } from "@/lib/citadel/lamps";
import { planOf } from "@/lib/citadel/plan";
import { fillRoom, nameProblem, nodeIdsOf, recallRoom, roomsOpenTo, sceneOf, tidy, walkOf } from "@/lib/citadel/rooms";
import type { Lamp, Mine } from "@/lib/citadel/types";
import { checkKept } from "@/lib/client/citadelKept";
import type { BookGraph, Topic } from "@/lib/types";
import { SAMPLE_NODES, SAMPLE_PAGES } from "./fixture";

const james = JSON.parse(readFileSync("data/samples/william-james-habit.json", "utf8")) as BookGraph;
const node = (id: string, pageNumber: number | null) => ({ ...SAMPLE_NODES[0], id, title: `Idea ${id}`, pageNumber });
const topic = (id: string, page: number, nodeIds: string[]): Topic => ({ id, title: id, question: "Why?", fromBook: false, page, nodeIds });
const book = (parts: Partial<BookGraph>): BookGraph => ({
  id: "small", title: "Small", chapter: "One", sourceType: "text", mapAuthor: "test", language: "en-IN", pages: SAMPLE_PAGES, nodes: [], edges: [], droppedUngroundedCount: 0, ...parts,
});
const rooms = (b: BookGraph) => planOf(b).towers.map((t) => t.rooms.map((r) => r.nodeId));

describe("the plan of a citadel", () => {
  it("builds a tower for each part and a room for each idea, in book order, the same every time", () => {
    const plan = planOf(james);
    expect(plan.towers.map((t) => t.topicId)).toEqual(james.topics!.map((t) => t.id));
    expect(nodeIdsOf(plan)).toEqual(james.topics!.flatMap((t) => t.nodeIds));
    expect(new Set(nodeIdsOf(plan)).size).toBe(james.nodes.length);
    expect(plan.joins).toHaveLength(james.edges.length);
    expect(planOf(structuredClone(james))).toEqual(plan);
  });

  it("gives every idea exactly one room when the book has no parts, or parts that repeat and forget ideas", () => {
    const nodes = ["a", "b", "c", "d", "e", "f", "g"].map((id, i) => node(id, i + 1));
    expect(rooms(book({ nodes })).flat()).toEqual(["a", "b", "c", "d", "e", "f", "g"]);
    // c is claimed twice. d is printed in the second part, b in the first, and e has no page.
    const topics = [topic("one", 1, ["a", "c", "gone"]), topic("two", 4, ["c", "f"]), topic("three", 6, ["c"])];
    const some = nodes.slice(0, 6).map((n) => (n.id === "e" ? { ...n, pageNumber: null } : n));
    expect(rooms(book({ nodes: some, topics }))).toEqual([["a", "c", "b"], ["f", "d"], ["e"]]);
    expect(rooms(book({}))).toEqual([]);
  });

  it("joins two rooms once, and only where the book joins them", () => {
    const nodes = [node("a", 1), node("b", 1)];
    const edge = (from: string, to: string) => ({ from, to, relation: "requires" as const });
    expect(planOf(book({ nodes, edges: [edge("a", "b"), edge("b", "a"), edge("a", "a"), edge("a", "gone")] })).joins).toEqual([{ from: "a", to: "b" }]);
  });
});

describe("a lamp", () => {
  const zone = process.env.TZ;
  beforeAll(() => void (process.env.TZ = "Asia/Kolkata"));
  afterAll(() => void (zone === undefined ? delete process.env.TZ : (process.env.TZ = zone)));
  const on = (day: number, hour = 21) => new Date(2027, 0, day, hour);

  it("comes due after 1, 3, 7 and 21 days, and then every 21", () => {
    let lamp: Lamp | undefined;
    let day = 1;
    for (const gap of [1, 3, 7, 21, 21]) {
      lamp = recall(lamp, true, on(day));
      expect(lamp).toEqual({ gap, due: on(day + gap, 0).getTime(), glow: "bright" });
      expect(lightOf(lamp, lamp.due - 1)).toBe("bright");
      expect(lightOf(lamp, lamp.due)).toBe("dim");
      day += gap;
    }
  });

  it("goes by the reader's own calendar day, also when the clocks change", () => {
    const late = recall(undefined, true, new Date(2027, 0, 1, 23, 59));
    expect(isDue(late, new Date(2027, 0, 2, 0, 0).getTime())).toBe(true);
    process.env.TZ = "America/New_York";
    const spring = recall(undefined, true, new Date(2027, 2, 13, 22));
    expect(new Date(recall(spring, true, new Date(2027, 2, 14, 9)).due).getHours()).toBe(0);
    process.env.TZ = "Asia/Kolkata";
  });

  it("goes back to one day when forgotten, and looks the same as a lamp that is due", () => {
    const old: Lamp = { gap: 21, due: on(5, 0).getTime(), glow: "bright" };
    const forgot = recall(old, false, on(6));
    expect(forgot).toEqual({ gap: 1, due: on(7, 0).getTime(), glow: "dim" });
    expect(lightOf(forgot, on(6).getTime())).toBe(lightOf(old, on(6).getTime()));
    expect(recall(forgot, true, on(7)).gap).toBe(3);
    expect(lightOf(recall(undefined, false, on(1)), on(9).getTime())).toBe("out");
  });

  it("does not grow by walking twice in one evening", () => {
    const first = recall(undefined, true, on(1));
    expect(recall(first, true, on(1, 22))).toEqual(first);
  });
});

describe("a room", () => {
  const plan = planOf(book({ nodes: [node("a", 1), node("b", 1), node("constructor", 1)] }));
  const nobody: Mine = { passed: [], rooms: {}, lamps: {} };
  const lantern = { object: "lantern", words: "  It shows\n the way \u{202e}" };

  it("opens only when its line has been read, and keeps tidy words", () => {
    expect(fillRoom(plan, nobody, "a", lantern)).toBe("This room opens once you have read its line.");
    expect(fillRoom(plan, nobody, "constructor", lantern)).toBeTypeOf("string");
    expect(fillRoom(plan, { ...nobody, passed: ["z"] }, "z", lantern)).toBeTypeOf("string");
    const passed = { ...nobody, passed: ["a"] };
    expect(fillRoom(plan, passed, "a", { ...lantern, words: " \n " })).toBeTypeOf("string");
    expect(fillRoom(plan, passed, "a", { ...lantern, words: "x".repeat(281) })).toBeTypeOf("string");
    expect(fillRoom(plan, passed, "a", { ...lantern, object: "../lamp" })).toBeTypeOf("string");
    expect(fillRoom(plan, passed, "a", lantern)).toMatchObject({ rooms: { a: { object: "lantern", words: "It shows the way" } } });
  });

  it("tidies the same text the same way twice, and leaves Indian scripts whole", () => {
    for (const text of ["a \u{202e} b", "e\u{200f}\u{301}", "क्\u{200d}ष  त्र"]) expect(tidy(tidy(text))).toBe(tidy(text));
    expect(tidy("क्\u{200d}ष")).toBe("क्\u{200d}ष");
    for (const name of ["Asha", "Mary Ann", "प्रेमचंद", "O'Neil"]) expect(nameProblem(name)).toBeNull();
    for (const name of ["", "a@b.c", "98765 43210", "http://x", "A".repeat(25)]) expect(nameProblem(name)).toBeTypeOf("string");
  });

  it("walks the filled rooms in order and says which are due", () => {
    const words = { object: "key", words: "It opens" };
    const now = new Date();
    const mine = recallRoom({ ...nobody, rooms: { b: words, a: words } }, "a", true, now);
    expect(walkOf(plan, mine, now.getTime())).toEqual([{ nodeId: "a", object: "key", due: false }, { nodeId: "b", object: "key", due: true }]);
    expect(recallRoom(nobody, "a", true, now)).toBe(nobody);
  });

  it("shows a friend's rooms only where the reader has filled their own", () => {
    const theirs = { a: { object: "key", words: "Mine" }, b: { object: "boat", words: "Also mine" } };
    expect(roomsOpenTo({}, theirs)).toEqual({});
    expect(roomsOpenTo({ b: { object: "nest", words: "My own" } }, theirs)).toEqual({ b: theirs.b });
  });

  it("draws every person's lamp in the same place in every room", () => {
    const mine: Mine = { passed: ["b"], rooms: { a: { object: "key", words: "It opens" } }, lamps: {} };
    const scene = sceneOf(plan, mine, 1, [{ name: "Asha", tint: 0, lamps: { a: "dim" }, rooms: {} }], 0);
    expect(scene.towers[0].rooms.map((r) => [r.object, r.open, r.lamps])).toEqual([
      ["key", true, [{ tint: 0, lit: "dim" }, { tint: 1, lit: "out" }]],
      [null, true, [{ tint: 0, lit: "out" }, { tint: 1, lit: "out" }]],
      [null, false, [{ tint: 0, lit: "out" }, { tint: 1, lit: "out" }]],
    ]);
  });
});

describe("what storage gives back", () => {
  const plan = planOf(book({ nodes: [node("a", 1), node("b", 1)] }));
  it("keeps what fits the book and drops the rest", () => {
    const good = { object: "key", words: "It opens" };
    const lamp = { gap: 3, due: 5, glow: "bright" };
    const kept = checkKept(plan, { rooms: { b: good, z: good, a: { object: "<img>", words: "It opens" } }, lamps: { b: lamp, a: lamp, z: lamp }, shared: { id: "x" }, unsent: true }, ["b", "z"]);
    expect(kept).toEqual({ passed: ["b"], rooms: { b: good }, lamps: { b: lamp }, shared: null, unsent: false });
    expect(checkKept(plan, { rooms: { b: good }, lamps: { b: { ...lamp, gap: 2 } } }, []).lamps).toEqual({});
    for (const junk of [null, "text", [], 7]) expect(checkKept(plan, junk, [])).toMatchObject({ rooms: {}, lamps: {}, shared: null });
  });
});
