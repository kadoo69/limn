import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GUESSES, guessIn } from "@/lib/client/guesses";
import { nodeById } from "@/lib/client/levels";
import { partsOf } from "@/lib/client/sittings";
import { checkPlaces, restsAt } from "@/lib/client/notePlaces";
import { checkGuesses, checkStickies, MOST, opening, placeOfSticky, pushApart, sentenceOfQuote } from "@/lib/client/stickies";
import type { BookGraph } from "@/lib/types";
const books = readdirSync("data/samples").filter((f) => f !== "examples.json").map((f) => JSON.parse(readFileSync(`data/samples/${f}`, "utf8")) as BookGraph);
const smith = books.find((b) => b.id === "adam-smith-division-of-labour")!;
const parts = partsOf(smith);

describe("the book's guesses", () => {
  // A story asks nothing back, so it has no guesses.
  it.each(books.filter((b) => b.kind !== "story").map((b) => [b.id, b] as const))("%s has one real, short guess for every part", (id, book) => {
    const { notes } = GUESSES[id];
    const placed = partsOf(book).map((part) => guessIn(book, part));
    expect(placed.map((g) => g?.nodeId)).toEqual(notes.map((n) => n.nodeId));
    expect(new Set(notes.map((n) => n.holds)).size).toBe(2);
    for (const { nodeId, says } of notes) {
      expect(nodeById(book, nodeId), nodeId).toBeTruthy();
      expect(says.split(/\s+/).length, says).toBeLessThan(12);
    }
    // Each hangs beside the sentence its line really starts in.
    for (const guess of placed) {
      const [cell, nth] = guess!.at.split("/");
      const sentences = partsOf(book).flatMap((p) => p.blocks).flatMap((b) => b.rows.flat()).find((c) => c.key === cell)!.sentences;
      const flat = (s: string) => s.replace(/\s+/g, " ").trim();
      const from = flat(sentences.slice(Number(nth)).join(""));
      const line = flat(nodeById(book, guess!.nodeId)!.verbatimPassage);
      expect(from.indexOf(line.slice(0, 40)), guess!.nodeId).toBeGreaterThanOrEqual(0);
      expect(from.indexOf(line.slice(0, 40)), guess!.nodeId).toBeLessThan(flat(sentences[Number(nth)]).length);
    }
  });

  it("uses a short belief for a chapter the reader added, and nothing when there is none", () => {
    const own: BookGraph = { ...smith, id: "own", sourceType: "text" };
    const guess = guessIn(own, parts[0]);
    expect(guess).toMatchObject({ holds: false, because: null });
    expect(guess!.says).toBe(nodeById(own, guess!.nodeId)!.commonMisconception);
    const silent = { ...own, nodes: own.nodes.map((n) => ({ ...n, commonMisconception: "x".repeat(120) })) };
    expect(guessIn(silent, parts[0])).toBeNull();
  });
});

describe("the reader's notes", () => {
  const cell = parts[0].blocks[0].rows[0][0];
  const flat = (s: string) => s.replace(/\s+/g, " ").trim();
  const note = { id: "a", at: `${cell.key}/1`, line: flat(cell.sentences[1]), text: "Mine", tint: 2 };

  it("finds the sentence that was tapped", () => {
    expect(sentenceOfQuote(parts, cell.key, note.line)).toEqual({ at: note.at, line: note.line });
    expect(placeOfSticky(parts, note)).toEqual({ part: parts[0].topic.id, page: parts[0].blocks[0].page });
  });

  it("keeps only what still fits the book", () => {
    expect(checkStickies(parts, [note])).toEqual([note]);
    expect(checkStickies(parts, [{ ...note, line: "Another edition." }, { ...note, id: 4 }, { ...note, text: " " }, null, "x"])).toEqual([]);
    expect(checkStickies(parts, "nonsense")).toEqual([]);
    const [long] = checkStickies(parts, [{ ...note, text: "a".repeat(900), tint: 99 }]);
    expect([long.text.length, long.tint]).toEqual([MOST, 0]);
    expect(checkGuesses(smith, [{ nodeId: "output", said: true }, { nodeId: "output", said: false }, { nodeId: "gone", said: true }, { nodeId: "dexterity", said: "yes" }])).toEqual([{ nodeId: "output", said: true }]);
  });

  it("shows the first words of a long note", () => {
    expect(opening("Ask Dad.", 46)).toBe("Ask Dad.");
    expect(opening("One chops, one fries, one plates", 12)).toBe("One chops…");
    expect(opening("a".repeat(60), 46)).toHaveLength(46);
  });
});

describe("the margin", () => {
  it("keeps a moved note at its line on another screen, and gives it its own place back where it does not fit", () => {
    const kept = checkPlaces(JSON.parse(JSON.stringify({ yo: { x: 0.5, y: -0.1 }, far: { x: 9, y: 0 }, odd: { x: "1", y: 0 }, none: null })));
    expect(kept).toEqual({ yo: { x: 0.5, y: -0.1 } });
    expect(checkPlaces("broken")).toEqual({});
    expect(restsAt(kept.yo, { left: 500, top: 0, width: 900 }, 1_000, 200, 1512)).toEqual({ left: 950, top: 910 });
    expect(restsAt(kept.yo, { left: 0, top: 0, width: 390 }, 1_000, 200, 390)).toEqual({ left: 182, top: 961 });
    expect(restsAt({ x: -0.6, y: 0 }, { left: 0, top: 0, width: 390 }, 1_000, 200, 390)).toBeNull();
  });

  it("pushes the lower of two notes down, past what does not move", () => {
    expect(pushApart([{ top: 0, height: 100 }, { top: 50, height: 100 }, { top: 400, height: 50 }], [], 18)).toEqual([0, 118, 400]);
    expect(pushApart([{ top: 90, height: 40 }, { top: 0, height: 60 }], [{ top: 70, height: 50 }], 18)).toEqual([216, 138]);
  });
});
