import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { BookGraph } from "@/lib/types";

interface CitadelData { bookId: string; joins: { from: string; to: string; why: string; quote: string }[]; objects: Record<string, { object: string; why: string }> }

const at = (...parts: string[]) => path.join(process.cwd(), "data", ...parts);
const read = <T,>(file: string) => JSON.parse(readFileSync(file, "utf8")) as T;
const flat = (text: string) => text.replace(/\s+/g, " ").trim();
const words = (value: unknown): string[] => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(words) : []);

const files = readdirSync(at("samples")).filter((f) => f !== "examples.json");

describe.each(files)("the stairs and objects of %s", (file) => {
  const book = read<BookGraph>(at("samples", file));
  const data = read<CitadelData>(at("citadel", file));
  const ids = book.nodes.map((n) => n.id);

  it("joins only real ideas, in the book's exact words, and never in a circle", () => {
    const print = flat(words(book.pages).join(" "));
    for (const { from, to, quote } of data.joins) {
      expect(ids).toContain(from);
      expect(ids).toContain(to);
      expect(print).toContain(flat(quote));
    }
    const goesRound = (id: string, seen: string[]): boolean => seen.includes(id) || data.joins.some((j) => j.from === id && goesRound(j.to, [...seen, id]));
    expect(ids.filter((id) => goesRound(id, []))).toEqual([]);
  });

  it("gives every idea one object, and no two the same", () => {
    expect(Object.keys(data.objects).sort()).toEqual([...ids].sort());
    const objects = Object.values(data.objects).map((o) => o.object);
    expect(new Set(objects).size).toBe(objects.length);
  });
});
