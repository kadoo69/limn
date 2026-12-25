import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { BookGraph } from "@/lib/types";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8")) as unknown;
interface Word { page: number; term: string; en: string; hi: string }

describe("the meanings of hard words", () => {
  it.each(readdirSync("data/words"))("%s: every word stands on its page as printed, once, with a short meaning", (name) => {
    const words = read(`data/words/${name}`) as Word[];
    const { pages } = read(`data/samples/${name}`) as BookGraph;
    const wrong = words.filter(({ page, term, en, hi }) => {
      const text = pages.find((p) => p.page === page)?.text ?? "";
      const whole = new RegExp(`(?<![\\p{L}\\p{M}])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{M}])`, "u");
      return !whole.test(text) || !en.trim() || !hi.trim() || Math.max(en.split(" ").length, hi.split(" ").length) > 12;
    });
    expect(wrong.map((w) => w.term)).toEqual([]);
    expect(new Set(words.map((w) => w.term.toLowerCase())).size).toBe(words.length);
  });
});
