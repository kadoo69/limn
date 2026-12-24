import { describe, expect, it } from "vitest";
import { breathsOf } from "@/lib/client/aloud";
import { layOut, type LaidBlock } from "@/lib/client/pageLayout";
import type { BookGraph } from "@/lib/types";

function buildPage() {
  let text = "";
  const append = (chunk: string): [number, number] => {
    const start = text.length;
    text += chunk;
    return [start, text.length];
  };
  const gap = () => {
    text += "\n\n";
  };
  return { append, gap, text: () => text };
}

function makeBlock(
  key: string,
  kind: LaidBlock["kind"],
  rows: LaidBlock["rows"],
): LaidBlock {
  return {
    key,
    page: 1,
    kind,
    level: 2,
    rows,
    headerRow: false,
    start: 0,
    end: 10,
    words: 5,
  };
}

describe("aloud reading order", () => {
  it("reads headings, paragraphs, table rows, and list items in order while skipping small print", () => {
    const p = buildPage();
    const headingRange = p.append("Neuromuscular Blockers");
    p.gap();
    const noteRange = p.append("3x Asked in: U-Oct25");
    p.gap();
    const textRange = p.append("First short line. Second short line.");
    p.gap();

    const tableStart = p.text().length;
    const r0c0 = p.append("Drug");
    p.append(" | ");
    const r0c1 = p.append("Route");
    p.append(" | ");
    const r0c2 = p.append("Type");
    p.append("\n");
    const r1c0 = p.append("Succinylcholine");
    p.append(" | ");
    const r1c1 = p.append("IV");
    p.append(" | ");
    const r1c2 = p.append("Depolarizing");
    p.append("\n");
    const r2c0 = p.append("Vecuronium");
    p.append(" | ");
    const r2c1 = p.append("   ");
    p.append(" | ");
    const r2c2 = p.append("Competitive");
    const tableEnd = p.text().length;
    p.gap();

    const listStart = p.text().length;
    const item0 = p.append("- Acts fast.");
    p.append("\n");
    const item1 = p.append("- Wears off quickly.");
    const listEnd = p.text().length;

    const book: BookGraph = {
      id: "pharma",
      title: "Pharmacology",
      chapter: "Chapter 2",
      sourceType: "text",
      mapAuthor: "test",
      language: "en-IN",
      pages: [
        {
          page: 1,
          text: p.text(),
          blocks: [
            { kind: "heading", range: headingRange, level: 2 },
            { kind: "text", range: noteRange },
            { kind: "text", range: textRange },
            {
              kind: "table",
              range: [tableStart, tableEnd],
              headerRow: true,
              rows: [
                [r0c0, r0c1, r0c2],
                [r1c0, r1c1, r1c2],
                [r2c0, r2c1, r2c2],
              ],
            },
            { kind: "list", range: [listStart, listEnd], items: [item0, item1] },
          ],
        },
      ],
      nodes: [],
      edges: [],
      droppedUngroundedCount: 0,
    };

    const breaths = breathsOf(layOut(book));
    expect(breaths).toEqual([
      { ids: ["1-0/0"], text: "Neuromuscular Blockers" },
      { ids: ["1-2/0", "1-2/1"], text: "First short line. Second short line." },
      { ids: ["1-3-0-0/0", "1-3-0-1/0", "1-3-0-2/0"], text: "Drug, Route, Type" },
      { ids: ["1-3-1-0/0", "1-3-1-1/0", "1-3-1-2/0"], text: "Succinylcholine, IV, Depolarizing" },
      { ids: ["1-3-2-0/0", "1-3-2-1/0", "1-3-2-2/0"], text: "Vecuronium, Competitive" },
      { ids: ["1-4-0/0"], text: "Acts fast." },
      { ids: ["1-4-1/0"], text: "Wears off quickly." },
    ]);
  });

  it("keeps long sentences in order as separate breaths and caps length for Bulbul", () => {
    const s0 = "Habit lowers friction.";
    const s1 = "Attention moves elsewhere.";
    const longSentence =
      "Repetition steadily turns a slow chain of deliberate movements into an automatic sequence so the mind can watch for surprises instead of guiding every small step of the hand and eye.";
    const s3 = "Then a surprise wakes you up.";
    const hugeSentence = "word ".repeat(500).trim();

    const blocks: LaidBlock[] = [
      makeBlock("1-0", "text", [[{ key: "1-0", sentences: [s0, s1, longSentence, s3] }]]),
      makeBlock("1-1", "text", [[{ key: "1-1", sentences: [hugeSentence] }]]),
    ];

    const breaths = breathsOf(blocks);
    expect(breaths).toHaveLength(5);
    expect(breaths[0]).toEqual({ ids: ["1-0/0", "1-0/1"], text: `${s0} ${s1}` });
    expect(breaths[1]).toEqual({ ids: ["1-0/2"], text: longSentence });
    expect(breaths[2]).toEqual({ ids: ["1-0/3"], text: s3 });
    expect(breaths[3].ids).toEqual(["1-1/0"]);
    expect(breaths[3].text.length).toBeLessThanOrEqual(2_400);
    expect([breaths[3].text, breaths[4].text].join(" ")).toBe(hugeSentence);
  });

  it("drops punctuation-only breaths and keeps Indic and numeric lines in order", () => {
    const blocks: LaidBlock[] = [
      makeBlock("1-0", "text", [[{ key: "1-0", sentences: ["---"] }]]),
      makeBlock("1-1", "text", [
        [{ key: "1-1", sentences: ["आदत प्रयास को कम करती है।", "अभ्यास से काम सरल होता है।"] }],
      ]),
      makeBlock("1-2", "table", [
        [
          { key: "1-2-0-0", sentences: ["..."] },
          { key: "1-2-0-1", sentences: ["***"] },
        ],
        [
          { key: "1-2-1-0", sentences: ["1890"] },
          { key: "1-2-1-1", sentences: ["42"] },
        ],
      ]),
    ];

    expect(breathsOf(blocks)).toEqual([
      {
        ids: ["1-1/0", "1-1/1"],
        text: "आदत प्रयास को कम करती है। अभ्यास से काम सरल होता है।",
      },
      {
        ids: ["1-2-1-0/0", "1-2-1-1/0"],
        text: "1890, 42",
      },
    ]);
  });
});
