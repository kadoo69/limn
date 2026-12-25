import { describe, expect, it } from "vitest";
import { relay, unlike, type Left } from "@/components/together/useStill";
import { notesWaiting, whereIs } from "@/components/together/where";
import type { Spot } from "@/lib/client/ahead";
import type { Mate } from "@/lib/together/types";

const mate: Mate = { key: "k", name: "Asha", tint: 1, highlights: [], notes: [], place: null };
const left = (id: string, at: string, text = id): Left => ({ mate, note: { id, at, line: "", text, tint: 0, to: null } });
const nth = (at: string) => Number(at.split("/")[1]);
const ids = (all: Left[]) => all.map(({ note }) => note.id + ":" + note.text);

describe("friends' notes on a page that is being read", () => {
  const lying = [left("a", "1-0/1"), left("c", "1-0/3")];
  const now = [left("a", "1-0/1", "new words"), left("b", "1-0/2")];
  it("tells what a friend has added, changed or taken back", () => expect(unlike(lying, now).sort()).toEqual(["a", "b", "c"]));
  it("changes nothing that is in sight, and gives the same list back", () => expect(relay(lying, now, () => false, nth)).toBe(lying));
  it("changes only what may change, in the order of the page", () => {
    expect(ids(relay(lying, now, (id) => id === "b", nth))).toEqual(["a:a", "b:b", "c:c"]);
    expect(ids(relay(lying, now, () => true, nth))).toEqual(["a:new words", "b:b"]);
  });
});

describe("where a friend is", () => {
  const spots = new Map<string, Spot>([["1-0/0", { part: "a", page: 1, nth: 0 }], ["1-0/1", { part: "a", page: 1, nth: 1 }], ["2-0/0", { part: "a", page: 2, nth: 2 }]]);
  const cells = new Map([["1-0", ["One. ", "Two. "]], ["2-0", ["Three. "]]]);
  const at = (sentence: string | null): Mate => ({ ...mate, place: { part: "a", at: sentence, writing: null } });
  it("is told from the reader's own page", () => {
    expect(whereIs(at("2-0/0"), spots, cells, "1-0/0").spot).toEqual({ at: "2-0/0", page: 2, way: "on", line: "Three." });
    expect(whereIs(at("1-0/1"), spots, cells, "1-0/0").spot?.way).toBe("same");
    expect(whereIs(at("1-0/1"), spots, cells, "2-0/0").spot?.way).toBe("earlier");
    expect(whereIs(at("1-0/1"), spots, cells, null).spot?.way).toBeNull();
  });
  it("knows a friend who is here without a page from one who is not here", () => {
    expect([whereIs(at(null), spots, cells, null), whereIs(mate, spots, cells, null)].map((w) => [w.here, w.spot])).toEqual([[true, null], [false, null]]);
  });
  it("offers a new note on a page already read, and counts the others as ahead", () => {
    const notes = [left("old", "1-0/0").note, left("new", "1-0/0").note, left("far", "2-0/0").note];
    const waiting = notesWaiting({ mates: [{ ...mate, notes }], opened: [], landed: ["new"] }, spots, "1-0/1");
    expect(waiting.missed?.id).toBe("new");
    expect(waiting.ahead).toMatchObject({ count: 1, name: "Asha", page: 2 });
  });
});
