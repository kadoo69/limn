import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { lineEnds } from "@/lib/client/lineEnds";
import { partsOf } from "@/lib/client/sittings";
import type { BookGraph } from "@/lib/types";

const folder = path.join(process.cwd(), "data", "samples");

describe.each(readdirSync(folder).filter((f) => f !== "examples.json"))("reading %s", (file) => {
  const book = JSON.parse(readFileSync(path.join(folder, file), "utf8")) as BookGraph;

  it("can open the room of every idea, part by part", () => {
    const opened = partsOf(book).flatMap((p) => [...lineEnds(book, p.blocks).values()].flat());
    expect(book.nodes.map((n) => n.id).filter((id) => !opened.includes(id))).toEqual([]);
  });
});
