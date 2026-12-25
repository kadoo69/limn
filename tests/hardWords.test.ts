import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cutAtWords, placeWords, type HardWord } from "@/lib/client/hardWords";
import { partsOf } from "@/lib/client/sittings";
import type { BookGraph } from "@/lib/types";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8")) as unknown;

describe("hard words on the page", () => {
  it.each(readdirSync("data/words"))("%s: every word is found where it is printed", (name) => {
    const words = read(`data/words/${name}`) as HardWord[];
    const parts = partsOf(read(`data/samples/${name}`) as BookGraph);
    const cells = new Map(parts.flatMap((p) => p.blocks).flatMap((b) => b.rows.flat()).map((c) => [c.key, c.sentences.join("")]));
    const placed = [...placeWords(parts, words)].flatMap(([key, all]) => all.map((p) => ({ term: p.word.term, printed: cells.get(key)?.slice(p.start, p.end) })));
    expect(placed.filter((p) => p.term !== p.printed)).toEqual([]);
    const found = new Set(placed.map((p) => p.term));
    expect(words.map((w) => w.term).filter((t) => !found.has(t))).toEqual([]);
  });

  it("cuts a run at the words in it and loses no letter", () => {
    const word = { page: 1, term: "aright", en: "", hi: "" };
    expect(cutAtWords(10, 30, [{ word, start: 4, end: 12 }, { word, start: 20, end: 26 }])).toEqual([
      { start: 10, end: 12, word }, { start: 12, end: 20, word: null }, { start: 20, end: 26, word }, { start: 26, end: 30, word: null },
    ]);
  });
});
