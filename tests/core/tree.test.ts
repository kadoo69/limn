import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { growTree } from "@/lib/client/tree";
import { topicsOf } from "@/lib/graph/topics";
import type { BookGraph } from "@/lib/types";

const DIR = path.join(process.cwd(), "data", "samples");
const books = readdirSync(DIR)
  .map((f) => JSON.parse(readFileSync(path.join(DIR, f), "utf8")) as BookGraph)
  .filter((b) => Array.isArray(b.nodes) && Array.isArray(b.pages));

describe("the tree of ideas", () => {
  it.each([350, 794, 1080])("shows every idea of every book once, on the page and clear of the others, at %i wide", (width) => {
    for (const book of books) {
      const tree = growTree(book, topicsOf(book).map((t) => t.nodeIds), width);
      expect(tree.leaves.map((l) => l.id).sort()).toEqual(book.nodes.map((n) => n.id).sort());
      for (const [i, a] of tree.leaves.entries()) {
        expect(a.x - tree.leaf / 2, `${book.id} ${a.id}`).toBeGreaterThanOrEqual(-1);
        expect(a.x + tree.leaf / 2, `${book.id} ${a.id}`).toBeLessThanOrEqual(width + 1);
        for (const b of tree.leaves.slice(i + 1)) expect(Math.abs(a.x - b.x) >= tree.leaf - 1 || Math.abs(a.y - b.y) >= 78, `${book.id}: ${a.id} and ${b.id}`).toBe(true);
      }
    }
  });
});
