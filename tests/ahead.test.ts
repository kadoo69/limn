import { describe, expect, it } from "vitest";
import { aheadOf, runsOf, sentenceAt, swipe, type Drawn, type Spot } from "@/lib/client/ahead";

const mark = (id: string, start: number, end: number, name: string | null = null): Drawn => ({ id, cell: "1-0", start, end, quote: "", tint: 0, name });

describe("highlights inside a sentence", () => {
  it("cuts a sentence where two highlights lie over each other, with the reader's own uppermost", () => {
    const runs = runsOf(20, 100, [mark("hers", 90, 110, "Mira"), mark("mine", 105, 130)]);
    expect(runs.map((r) => [r.start, r.end, r.marks.map((m) => m.id)])).toEqual([[0, 5, ["hers"]], [5, 10, ["mine", "hers"]], [10, 20, ["mine"]]]);
    expect(runs.map((r) => [r.first, r.last])).toEqual([[false, false], [true, false], [false, false]]);
  });
  it("leaves a sentence whole when nothing is on it", () => {
    expect(runsOf(8, 0, [mark("a", 8, 12)])).toEqual([{ start: 0, end: 8, marks: [], first: false, last: false }]);
  });
});

describe("a swipe", () => {
  const cells = new Map([["1-0", ["One two. ", "Three four."]], ["1-1", ["Five six."]]]);
  it("counts characters in the cell, joins its sentences and leaves loose spaces out", () => {
    expect(swipe(cells, [{ sentence: "1-0/0", start: 3, end: 9 }, { sentence: "1-0/1", start: 0, end: 5 }, { sentence: "1-1/0", start: 0, end: 4 }], 1200)).toEqual([
      { cell: "1-0", start: 4, end: 14, quote: "two. Three" }, { cell: "1-1", start: 0, end: 4, quote: "Five" },
    ]);
  });
  it("drops a swipe over nothing", () => expect(swipe(cells, [{ sentence: "1-0/0", start: 8, end: 9 }], 1200)).toEqual([]));
  it("knows the sentence a character is in", () => expect([0, 8, 9, 99].map((c) => sentenceAt(["One two. ", "Three four."], c))).toEqual([0, 0, 1, 1]));
});

describe("notes that wait", () => {
  const spots = new Map<string, Spot>([["1-0/0", { part: "a", page: 1, nth: 0 }], ["1-0/1", { part: "a", page: 1, nth: 1 }], ["6-0/0", { part: "b", page: 6, nth: 2 }], ["7-0/0", { part: "b", page: 7, nth: 3 }]]);
  const folded = [{ id: "z", at: "7-0/0", name: "Mira" }, { id: "x", at: "1-0/0", name: "Leo" }, { id: "y", at: "6-0/0", name: "Mira" }];
  it("counts only what is still ahead and names the nearest page", () => {
    expect(aheadOf(spots, folded, "1-0/0")).toEqual({ count: 2, name: "Mira", page: 6, part: "b" });
    expect(aheadOf(spots, folded, null)).toEqual({ count: 3, name: null, page: 1, part: "a" });
    expect(aheadOf(spots, folded, "7-0/0")).toBeNull();
  });
});
