import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { countLit, nextStep, surname } from "@/components/palace/next";
import { palaceBook } from "@/lib/citadel/book";
import { nodeIdsOf, sceneOf, walkOf } from "@/lib/citadel/rooms";
import type { Mine } from "@/lib/citadel/types";
import type { BookGraph } from "@/lib/types";

const load = (id: string) => palaceBook(JSON.parse(readFileSync(`data/samples/${id}.json`, "utf8")) as BookGraph);
const [seneca, mill] = [load("seneca-shortness-of-life"), load("mill-on-liberty")];
const NOW = 1_000_000;

/** A book of which so many lines have been read, so many ideas kept, and so many of those are due. */
function begun(book: typeof seneca, passed: number, kept: number, due = 0) {
  const ids = nodeIdsOf(book.plan);
  const mine: Mine = {
    passed: ids.slice(0, passed), rooms: Object.fromEntries(ids.slice(0, kept).map((id) => [id, { object: "key", words: "My words" }])),
    lamps: Object.fromEntries(ids.slice(0, kept).map((id, i) => [id, { gap: 1 as const, due: i < due ? NOW - 1 : NOW + 1, glow: "bright" as const }])),
  };
  return { book, scene: sceneOf(book.plan, mine, 0, [], NOW), tint: 0, due: walkOf(book.plan, mine, NOW).filter((s) => s.due).length };
}

describe("the next step", () => {
  it("is what burns low, then what has been read and has no light, then the next page", () => {
    const [ids, all] = [nodeIdsOf(seneca.plan), nodeIdsOf(seneca.plan).length];
    expect(nextStep([begun(seneca, 4, 2), begun(mill, 3, 3, 2)], seneca.plan.bookId)).toMatchObject({ does: "walk", bookId: mill.plan.bookId, count: 2 });
    expect(nextStep([begun(mill, 3, 3), begun(seneca, 4, 2)], null)).toMatchObject({ does: "light", nodeId: ids[2] });
    expect(nextStep([begun(seneca, 2, 2)], null)).toMatchObject({ does: "read", nodeId: ids[2], page: seneca.ideas[ids[2]].page });
    expect(nextStep([begun(seneca, all, all)], null)).toMatchObject({ does: "walk", nodeId: null });
    expect(nextStep([], null)).toBeNull();
  });

  it("stays with the book that was read last", () => {
    const both = [begun(mill, 3, 1), begun(seneca, 3, 1)];
    expect(nextStep(both, null)?.bookId).toBe(mill.plan.bookId);
    expect(nextStep(both, seneca.plan.bookId)?.bookId).toBe(seneca.plan.bookId);
  });

  it("counts only the reader's own lamps", () => {
    const one = begun(seneca, 3, 2);
    one.scene.towers[0].rooms[2].lamps.push({ tint: 1, lit: "bright" });
    expect(countLit([one])).toEqual({ lit: 2, all: nodeIdsOf(seneca.plan).length });
    expect(surname("Lucius Annaeus Seneca")).toBe("Seneca");
  });
});
