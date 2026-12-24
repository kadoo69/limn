import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { unlit, viewsOf } from "@/components/palace/views";
import { palaceBook } from "@/lib/citadel/book";
import type { SceneCitadel } from "@/lib/citadel/types";
import { rowsOf } from "@/lib/client/city/arrange";
import type { BookGraph } from "@/lib/types";

const samples = readdirSync("data/samples").filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(`data/samples/${f}`, "utf8")) as BookGraph).filter((b) => Array.isArray(b.nodes));
const seneca = palaceBook(samples.find((b) => b.id === "seneca-shortness-of-life")!);
const id = seneca.plan.bookId;
const [first, second, third] = seneca.plan.towers[0].rooms.map((r) => r.nodeId);

let kept: Map<string, string>;
beforeEach(() => {
  kept = new Map();
  vi.resetModules();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage }));
});
afterEach(() => vi.unstubAllGlobals());

describe("the palace pages", () => {
  it("prints only sentences that stand in the book, word for word", () => {
    for (const book of samples) {
      const text = book.pages.map((p) => p.text).join(" ").replace(/\s+/g, " ");
      for (const { line } of palaceBook(book).print) expect(text).toContain(line);
    }
    expect(seneca.print.length).toBeGreaterThan(0);
  });

  it("offers a room for a line that was read, and never twice for one part", async () => {
    const { passLine, roomToFill } = await import("@/lib/client/passed");
    expect(roomToFill(id, [first, second])).toBeNull();
    passLine(id, second);
    expect(roomToFill(id, [first, second])).toBe(second);
    kept.set(`limn:citadel:${id}`, JSON.stringify({ rooms: { [first]: { object: "key", words: "I had it open" } } }));
    expect(roomToFill(id, [first, second])).toBeNull();
    passLine(id, third);
    expect(roomToFill(id, [third])).toBe(third);
  });

  it("takes the rooms away with a chapter that is removed", async () => {
    const { dropBook } = await import("@/lib/client/storage");
    kept.set("limn:citadel:own-1", "{}");
    kept.set("limn:passed:own-1", "[]");
    dropBook("own-1");
    expect([...kept.keys()].filter((k) => k.endsWith("own-1"))).toEqual([]);
  });

  it("shows a friend's words only in a room the reader has filled, and hangs no lantern in an empty one", () => {
    const scene: SceneCitadel = { ...seneca.plan, towers: seneca.plan.towers.map((t) => ({ ...t, rooms: t.rooms.map((r) => ({ ...r, open: true, object: null, lamps: [{ tint: 0, lit: "out" as const }] })) })) };
    const words = { object: "key", words: "Theirs" };
    const views = viewsOf(seneca, scene, { [first]: { object: "jug", words: "Mine" } }, [{ name: "Ana", tint: 1, rooms: { [first]: words, [second]: words } }]);
    expect(views.find((v) => v.nodeId === first)?.friends).toHaveLength(1);
    expect(views.find((v) => v.nodeId === second)?.friends).toEqual([]);
    expect(unlit(scene).towers[0].rooms[0].lamps).toEqual([]);
  });

  it("has ground to build on before the first book", () => {
    expect(rowsOf(0, false)).toEqual([0]);
  });
});
