import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lastTime, planSkip, pullOf } from "@/lib/client/readOn";
import { partsOf } from "@/lib/client/sittings";
import type { BookGraph } from "@/lib/types";

const book = JSON.parse(readFileSync("data/samples/marcus-aurelius-meditations.json", "utf8")) as BookGraph;
const parts = partsOf(book);

describe("reading on", () => {
  it("tells at most two ideas of the same part, then lands on the next line", () => {
    const a = (id: string, part: string) => ({ id, part });
    expect(planSkip([], "x")).toBeNull();
    expect(planSkip([a("1", "x")], "x")).toEqual({ missed: [], land: "1" });
    expect(planSkip([a("1", "x"), a("2", "x"), a("3", "x"), a("4", "x")], "x")).toEqual({ missed: ["1", "2"], land: "3" });
    expect(planSkip([a("1", "x"), a("2", "y"), a("3", "y")], "x")).toEqual({ missed: ["1"], land: "2" });
    expect(planSkip([a("1", "y"), a("2", "z")], "x")).toEqual({ missed: [], land: "1" });
    expect(planSkip([a("1", "x"), a("2", "x")], "x")).toEqual({ missed: ["1"], land: "2" });
  });

  it("pulls with a line that is printed in the book", () => {
    const flat = (s: string) => s.replace(/\s+/g, " ");
    const lines = parts.flatMap((p) => pullOf(book, parts, p) ?? []);
    expect(lines.length).toBeGreaterThan(0);
    for (const n of lines) expect(flat(book.pages.map((p) => p.text).join(" "))).toContain(flat(n.verbatimPassage));
  });

  it("finds the sentence the reader stopped at, and forgets one the book does not have", () => {
    const part = parts[1];
    const text = part.blocks.findLast((b) => b.kind === "text")!;
    const { key, sentences } = text.rows[0][0];
    const found = lastTime(book, parts, { part: part.topic.id, sentence: `${key}/0` });
    expect(found).toMatchObject({ line: sentences[0].trim(), page: text.page });
    expect(found!.before.length).toBeGreaterThan(0);
    expect(lastTime(book, parts, { part: part.topic.id, sentence: "99-9/0" })).toBeNull();
    expect(lastTime(book, parts, "nonsense")).toBeNull();
  });
});
