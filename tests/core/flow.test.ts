import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { numberedAsInFile } from "@/lib/client/chapter";
import { layOut } from "@/lib/client/pageLayout";
import { partsOf } from "@/lib/client/sittings";
import { growTree } from "@/lib/client/tree";
import { frontMatterOf, joinPages } from "@/lib/flow";
import { repairTitle, shapeParts } from "@/lib/parts";
import { buildPageLayout } from "@/lib/sarvam/documentAi";
import type { BookGraph, BookPage, ConceptNode, Topic } from "@/lib/types";
import { groundGraph } from "@/lib/verify/grounding";

const loadFixture = (name: string): BookGraph =>
  JSON.parse(readFileSync(path.join(process.cwd(), "tests", "fixtures", "own", name), "utf8")) as BookGraph;

const wordsOf = (pages: BookPage[]): string[] => pages.flatMap((p) => p.text.match(/\S+/g) ?? []);

function makePage(
  page: number,
  specs: ({ kind: "text"; text: string } | { kind: "heading"; level: 1 | 2 | 3; text: string })[],
): BookPage {
  let text = "";
  const blocks: NonNullable<BookPage["blocks"]> = [];
  for (const spec of specs) {
    if (text.length > 0) text += "\n\n";
    const start = text.length;
    text += spec.text;
    const end = text.length;
    blocks.push(
      spec.kind === "heading"
        ? { kind: "heading", level: spec.level, range: [start, end] }
        : { kind: "text", range: [start, end] },
    );
  }
  return { page, text, blocks };
}

function collapseHyphenPairs(tokens: string[], pairs: [string, string, string][]): string[] {
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const match = pairs.find(([a, b]) => tokens[i] === a && tokens[i + 1] === b);
    if (match) {
      out.push(match[2]);
      i += 1;
    } else {
      out.push(tokens[i]);
    }
  }
  return out;
}

function expectExactRanges(pages: BookPage[]): void {
  for (const page of pages) {
    expect(page.text.length).toBeGreaterThan(0);
    const blocks = page.blocks ?? [];
    expect(blocks.length).toBeGreaterThan(0);
    let prevEnd = 0;
    for (const block of blocks) {
      const [s, e] = block.range;
      expect(s).toBeGreaterThanOrEqual(prevEnd);
      expect(e).toBeGreaterThan(s);
      expect(e).toBeLessThanOrEqual(page.text.length);
      expect(page.text.slice(s, e).trim().length).toBeGreaterThan(0);
      prevEnd = e;
      if (block.kind === "list") {
        let itemEnd = s;
        for (const [is, ie] of block.items) {
          expect(is).toBeGreaterThanOrEqual(itemEnd);
          expect(ie).toBeGreaterThan(is);
          expect(ie).toBeLessThanOrEqual(e);
          itemEnd = ie;
        }
      } else if (block.kind === "table") {
        let cellEnd = s;
        for (const row of block.rows) {
          for (const [cs, ce] of row) {
            expect(cs).toBeGreaterThanOrEqual(cellEnd);
            expect(ce).toBeGreaterThanOrEqual(cs);
            expect(ce).toBeLessThanOrEqual(e);
            cellEnd = ce;
          }
        }
      }
    }
  }
}

describe("flow and part shaping", () => {
  it("rejoins book.json across page ends, resolves hyphens by evidence, omits empty pages, and keeps ranges exact", () => {
    const book = loadFixture("book.json");
    const joined = joinPages(book.pages);

    expect(joined.map((p) => p.page)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(joined[1].text).toContain("legislative halls must have new coats, coats to change");
    expect(joined[2].text).toContain("the most important messages");
    expect(joined[2].text).not.toContain("impor-");
    expect(joined[5].text).toContain("the parish bell-rope, as for a fire");
    expect(joined[6].text).toContain("Seville and Granada, from time to time");

    const expectedWords = collapseHyphenPairs(wordsOf(book.pages), [
      ["impor-", "tant", "important"],
      ["bell-", "rope,", "bell-rope,"],
    ]);
    expect(wordsOf(joined)).toEqual(expectedWords);
    expectExactRanges(joined);

    const headings = joined.flatMap((p) =>
      (p.blocks ?? []).filter((b) => b.kind === "heading").map((b) => p.text.slice(b.range[0], b.range[1])),
    );
    expect(headings).toEqual(["Where I Lived", "Section 2", "Section 3"]);

    const renumbered = numberedAsInFile({ ...book, pages: joined }, [11, 12, 13, 14, 15, 16, 17, 18]);
    expect(renumbered.pages.map((p) => p.page)).toEqual([11, 12, 13, 14, 15, 16, 17]);
  });

  it("rejoins columns.json inside pages and across pages while keeping table and list ranges exact", () => {
    const columns = loadFixture("columns.json");
    const joined = joinPages(columns.pages);

    expect(joined.map((p) => p.page)).toEqual([1, 2, 3, 4]);
    expect(joined[0].text).toContain("something to do, or rather something to be.");
    expect(joined[1].text).toContain(
      "getting experience of that kind, I should have to cut your acquaintance altogether.",
    );
    expect(joined[2].text).toContain("if it were sublime, to know it by experience");
    expect(joined[2].text).toContain("if you have learned the history of her crops");

    const expectedWords = collapseHyphenPairs(wordsOf(columns.pages), [["some-", "thing", "something"]]);
    expect(wordsOf(joined)).toEqual(expectedWords);
    expectExactRanges(joined);

    const lastPage = joined[3];
    expect(lastPage.blocks?.map((b) => b.kind)).toEqual(["heading", "table", "list"]);
    const table = lastPage.blocks?.[1];
    expect(table?.kind).toBe("table");
    if (table?.kind === "table") {
      expect(table.rows.map((r) => r.map(([s, e]) => lastPage.text.slice(s, e)))).toEqual([
        ["Boards", "8.03"],
        ["Laths", "1.25"],
        ["Two windows with glass", "2.43"],
      ]);
    }
    const list = lastPage.blocks?.[2];
    expect(list?.kind).toBe("list");
    if (list?.kind === "list") {
      expect(list.items.map(([s, e]) => lastPage.text.slice(s, e))).toEqual([
        "One axe, borrowed",
        "Two weeks of work",
      ]);
    }
  });

  it("rejoins Hindi Devanagari and Tamil page breaks, keeps danda/full-stop boundaries, and resolves Indic hyphens", () => {
    const hindi: BookPage[] = [
      makePage(1, [
        { kind: "heading", level: 2, text: "अभ्यास का बल" },
        { kind: "text", text: "अभ्यास से मनुष्य के भीतर एक स्थायी" },
      ]),
      makePage(2, [
        { kind: "text", text: "प्रवृत्ति बनती है।" },
        { kind: "text", text: "पुस्तकालय में अनेक ग्रंथ रखे हैं।" },
        { kind: "text", text: "इस विशाल पुस्तका-" },
      ]),
      makePage(3, [{ kind: "text", text: "लय में वह धीरे-" }]),
      makePage(4, [
        { kind: "text", text: "धीरे पढ़ने लगा।" },
        { kind: "heading", level: 2, text: "निष्कर्ष" },
        { kind: "text", text: "सच्चा अभ्यास जीवन बदलता है।" },
      ]),
    ];

    const joined = joinPages(hindi);
    expect(joined.map((p) => p.page)).toEqual([1, 2, 4]);
    expect(joined[0].text).toBe("अभ्यास का बल\n\nअभ्यास से मनुष्य के भीतर एक स्थायी प्रवृत्ति बनती है।");
    expect(joined[1].text).toBe("पुस्तकालय में अनेक ग्रंथ रखे हैं।\n\nइस विशाल पुस्तकालय में वह धीरे-धीरे पढ़ने लगा।");
    expect(joined[2].text).toBe("निष्कर्ष\n\nसच्चा अभ्यास जीवन बदलता है।");
    expect(joined[2].blocks?.[0]).toMatchObject({ kind: "heading" });
    expectExactRanges(joined);

    const expectedWords = collapseHyphenPairs(wordsOf(hindi), [
      ["पुस्तका-", "लय", "पुस्तकालय"],
      ["धीरे-", "धीरे", "धीरे-धीरे"],
    ]);
    expect(wordsOf(joined)).toEqual(expectedWords);

    const tamil = joinPages([
      { page: 1, text: "பழக்கம் மனிதனின் செயல்களை எளிதாக" },
      { page: 2, text: "மாற்றுகிறது.\n\nபுதிய பழக்கம் நேரம் எடுக்கும்." },
    ]);
    expect(tamil[0].text).toBe("பழக்கம் மனிதனின் செயல்களை எளிதாக மாற்றுகிறது.");
    expect(tamil[1].text).toBe("புதிய பழக்கம் நேரம் எடுக்கும்.");
  });

  it("keeps a poem's lines as lines and never swallows a heading", () => {
    const poemStanzas: BookPage[] = [
      {
        page: 1,
        text:
          "Two roads diverged in a yellow wood,\nAnd sorry I could not travel both\nAnd be one traveler, long I stood\n\n" +
          "Then took the other, as just as fair,\nAnd having perhaps the better claim,",
      },
      {
        page: 2,
        text: "Because it was grassy and wanted wear;\nThough as for that the passing there",
      },
    ];
    const joinedStanzas = joinPages(poemStanzas);
    expect(joinedStanzas).toHaveLength(2);
    expect(joinedStanzas[0].text.split("\n")).toHaveLength(6);
    expect(joinedStanzas[0].blocks).toHaveLength(2);

    const lineBlocks: BookPage[] = [
      {
        page: 1,
        text: "कलम, आज उनकी जय बोल,\n\nजला अस्थियाँ बारी-बारी\n\nचिटकाई जिनमें चिंगारी,\n\nजो चढ़ गये पुण्यवेदी पर",
      },
    ];
    expect(joinPages(lineBlocks)[0].blocks).toHaveLength(4);

    const beforeHeading: BookPage[] = [
      makePage(1, [
        { kind: "text", text: "An incomplete lead into the next part" },
        { kind: "heading", level: 2, text: "Chapter Heading" },
        { kind: "text", text: "Body text starts here." },
      ]),
    ];
    const keptHeading = joinPages(beforeHeading);
    expect(keptHeading[0].blocks?.map((b) => b.kind)).toEqual(["text", "heading", "text"]);
    expect(keptHeading[0].text.slice(...keptHeading[0].blocks![1].range)).toBe("Chapter Heading");
  });

  it("strips repeating running heads and page numbers only when they repeat on 3+ pages or every page of a short file", () => {
    const fourPages: BookPage[] = [
      { page: 1, text: "Walden 1\n\nFirst paragraph ends cleanly.\n\n1" },
      { page: 2, text: "2 Walden\n\nSecond paragraph runs over the\n\n2" },
      { page: 3, text: "Walden 3\n\npage break cleanly.\n\n3" },
      { page: 4, text: "4 Walden\n\nFinal paragraph here.\n\n4" },
    ];
    const cleaned = joinPages(fourPages);
    expect(cleaned.map((p) => p.page)).toEqual([1, 2, 4]);
    expect(cleaned.map((p) => p.text).join("\n")).not.toContain("Walden");
    expect(cleaned[1].text).toBe("Second paragraph runs over the page break cleanly.");

    const shortFile = joinPages([
      { page: 1, text: "Walden\n\nPage one sentence.\n\n1" },
      { page: 2, text: "Walden\n\nPage two sentence.\n\n2" },
    ]);
    expect(shortFile.map((p) => p.text).join("\n")).not.toContain("Walden");

    // Repeated on only 2 of 4 pages: must stay.
    const rare = joinPages([
      { page: 1, text: "Note line\n\nAlpha sentence." },
      { page: 2, text: "Note line\n\nBeta sentence." },
      { page: 3, text: "Gamma sentence." },
      { page: 4, text: "Delta sentence." },
    ]);
    expect(rare[0].text).toContain("Note line");

    // Structural headings with changing numbers are never stripped.
    const sections = joinPages([
      { page: 1, text: "Section 1\n\nAlpha text." },
      { page: 2, text: "Section 2\n\nBeta text." },
      { page: 3, text: "Section 3\n\nGamma text." },
    ]);
    expect(sections.map((p) => p.text.split("\n")[0])).toEqual(["Section 1", "Section 2", "Section 3"]);
  });

  it("keeps front lines in book pages while starting part 1 at the first real paragraph", () => {
    const raw = loadFixture("book.json");
    const pages = joinPages(raw.pages);
    expect(pages[0].text).toContain("A test copy");
    expect(frontMatterOf(pages[0], raw.title).subtitle).toBe("A test copy");

    const book: BookGraph = { ...raw, pages };
    const laid = layOut(book);
    expect(laid[0].kind).toBe("text");
    expect(laid[0].rows[0][0].sentences[0]).toMatch(/^I see young men, my townsmen/);
    const parts = partsOf(book);
    expect(parts[0].blocks[0].rows[0][0].sentences[0]).toMatch(/^I see young men, my townsmen/);
  });

  it("shapes book.json and columns.json into 4 to 8 minute parts with clean titles, no small-letter starts, and an IdeaTree", () => {
    const rawBook = loadFixture("book.json");
    const bookPages = joinPages(rawBook.pages);
    const groundedBook = groundGraph({ nodes: rawBook.nodes, edges: rawBook.edges }, bookPages);
    const shapedBookData = shapeParts(
      { topics: rawBook.topics ?? [], nodes: groundedBook.nodes, edges: groundedBook.edges },
      bookPages,
      { bookTitle: rawBook.title, language: rawBook.language },
    );
    const shapedBook: BookGraph = {
      ...rawBook,
      pages: bookPages,
      nodes: shapedBookData.nodes,
      edges: shapedBookData.edges,
      topics: shapedBookData.topics,
    };

    const bookParts = partsOf(shapedBook);
    expect(bookParts.length).toBeGreaterThanOrEqual(3);
    expect(bookParts.length).toBeLessThanOrEqual(4);
    expect(shapedBook.nodes.length).toBeLessThanOrEqual(24);
    for (const part of bookParts) {
      expect(part.minutes).toBeGreaterThanOrEqual(4);
      expect(part.minutes).toBeLessThanOrEqual(8);
      expect(part.topic.nodeIds.length).toBeGreaterThanOrEqual(3);
      expect(part.topic.nodeIds.length).toBeLessThanOrEqual(5);
      expect(part.topic.title).not.toMatch(/^Section \d+$/i);
      expect(part.topic.title.toLowerCase()).not.toBe(rawBook.title.toLowerCase());
      const firstSentence = part.blocks[0]?.rows[0]?.[0]?.sentences[0]?.trim() ?? "";
      expect(firstSentence).not.toMatch(/^\p{Ll}/u);
    }

    const pointTitles = shapedBook.nodes.map((n) => n.title.toLowerCase());
    expect(new Set(pointTitles).size).toBe(pointTitles.length);
    for (const node of shapedBook.nodes) {
      expect(node.title).not.toContain("Moulnewt");
      expect(node.title).not.toMatch(/\s\d+$/);
    }
    const idSuffixes = shapedBook.nodes.map((n) => n.id.replace(/^t\d+_p\d+_/, ""));
    expect(idSuffixes.filter((s) => s === "the_news_and_the_post_office").length).toBeLessThanOrEqual(1);

    const tree = growTree(shapedBook, bookParts.map((p) => p.topic.nodeIds), 1080);
    expect(tree.leaves.map((l) => l.id).sort()).toEqual(shapedBook.nodes.map((n) => n.id).sort());

    expect(
      repairTitle(
        "Moulnewt Season as Crisis",
        "The loon retires to solitary ponds to spend it.",
        bookPages[1].text,
      ),
    ).toBe("Moulting Season as Crisis");
    expect(
      repairTitle(
        "Labor under mistake 2",
        "By a seeming fate, commonly called necessity, they are employed.",
        bookPages[0].text,
      ),
    ).toBe("Labor under mistake");

    const rawCols = loadFixture("columns.json");
    const colPages = joinPages(rawCols.pages);
    const groundedCols = groundGraph({ nodes: rawCols.nodes, edges: rawCols.edges }, colPages);
    const shapedColsData = shapeParts(
      { topics: rawCols.topics ?? [], nodes: groundedCols.nodes, edges: groundedCols.edges },
      colPages,
      { bookTitle: rawCols.title, language: rawCols.language },
    );
    const shapedCols: BookGraph = {
      ...rawCols,
      pages: colPages,
      nodes: shapedColsData.nodes,
      edges: shapedColsData.edges,
      topics: shapedColsData.topics,
    };
    const colParts = partsOf(shapedCols);
    expect(colParts.length).toBeGreaterThanOrEqual(3);
    expect(colParts.length).toBeLessThanOrEqual(4);
    expect(shapedCols.nodes.length).toBeLessThanOrEqual(24);
    for (const part of colParts) {
      expect(part.minutes).toBeGreaterThanOrEqual(4);
      expect(part.minutes).toBeLessThanOrEqual(8);
      expect(part.topic.nodeIds.length).toBeGreaterThanOrEqual(2);
      expect(part.topic.nodeIds.length).toBeLessThanOrEqual(5);
      expect(part.topic.title.toLowerCase()).not.toBe(rawCols.title.toLowerCase());
      const firstSentence = part.blocks[0]?.rows[0]?.[0]?.sentences[0]?.trim() ?? "";
      expect(firstSentence).not.toMatch(/^\p{Ll}/u);
    }
    for (const node of shapedCols.nodes) expect(node.title).not.toMatch(/\s2$/);
  });

  it("moves Document AI captions and footnotes to page end and removes inline footnote sup marks", () => {
    const layout = buildPageLayout([
      {
        layout_tag: "paragraph",
        text: "The parish<sup>1</sup> bell-rope, scaled by x<sup>2</sup>, is pulled",
        reading_order: 1,
      },
      { layout_tag: "caption", text: "Figure 1: Concord pond in autumn.", reading_order: 2 },
      { layout_tag: "footnote", text: "¹ Added by the author in 1854.", reading_order: 3 },
      { layout_tag: "paragraph", text: "whenever a fire breaks out in town.", reading_order: 4 },
    ]);
    const joined = joinPages([{ page: 1, text: layout.text, blocks: layout.blocks }]);
    expect(joined).toHaveLength(1);
    expectExactRanges(joined);
    const texts = joined[0].blocks!.map((b) => joined[0].text.slice(b.range[0], b.range[1]));
    expect(texts).toEqual([
      "The parish bell-rope, scaled by x2, is pulled whenever a fire breaks out in town.",
      "Figure 1: Concord pond in autumn.",
      "¹ Added by the author in 1854.",
    ]);
  });

  it("joins 60 pages without a wait and keeps more parts on a long chapter", () => {
    const sample = loadFixture("book.json").pages;
    const sixty: BookPage[] = Array.from({ length: 60 }, (_, i) => {
      const src = sample[i % sample.length];
      return { page: i + 1, text: `Running Head ${i + 1}\n\n${src.text}\n\n${i + 1}` };
    });
    joinPages(sixty.slice(0, 2));
    const started = performance.now();
    const out = joinPages(sixty);
    const elapsed = performance.now() - started;

    expect(elapsed).toBeLessThan(500);
    expect(out.length).toBeGreaterThan(30);
    expect(out[0].text).not.toContain("Running Head");

    // A 60-minute chapter (~12,700 words) keeps ~10 parts of 4 to 8 minutes rather than merging into giant parts.
    const adjs = [
      "Alpine", "Molten", "Sandstone", "Arctic", "Brackish", "Tropical", "Coastal", "Arid", "Thermal", "Glacial",
      "Ringed", "Alluvial", "Basalt", "Peat", "Golden", "Granite", "Chalk", "Porous", "Limestone", "Windswept",
    ];
    const subjects = [
      "glaciers", "volcanoes", "canyons", "tundra", "estuaries", "reefs", "monsoons", "steppes", "geysers", "fjords",
      "atolls", "deltas", "plateaus", "marshes", "savannas", "basins", "moraines", "aquifers", "caverns", "dunes",
    ];
    const verbs = [
      "carve", "erupt", "erode", "freeze", "mingle", "shelter", "drench", "stretch", "spout", "wind",
      "ring", "spread", "rise", "filter", "warm", "collect", "ridge", "store", "echo", "drift",
    ];
    const places = [
      "valleys", "ridges", "gorges", "lichen", "tides", "corals", "paddies", "grasses", "steam", "cliffs",
      "lagoons", "silt", "tablelands", "reeds", "acacias", "watersheds", "boulders", "gravel", "chambers", "sands",
    ];
    const lineFor = (i: number) => `The ${adjs[i]} ${subjects[i]} ${verbs[i]} ${places[i]} without any pause.`;
    const filler = "Simple words make steady reading across a long chapter. ".repeat(70).trim();
    const longPages: BookPage[] = Array.from({ length: 20 }, (_, i) => ({
      page: i + 1,
      text: `${lineFor(i)}\n\n${filler}`,
    }));
    const makeNode = (i: number): ConceptNode => ({
      id: `t${i + 1}_p1_${subjects[i]}`,
      title: `${adjs[i]} ${subjects[i]}`,
      summary: lineFor(i),
      keyMechanism: lineFor(i),
      commonMisconception: "",
      verbatimPassage: lineFor(i),
      pageNumber: i + 1,
      grounded: true,
      depth: 0,
      questions: { open: "Q?", narrower: "Q?", devil: "Q?", fresh: "Q?" },
    });
    const longTopics: Topic[] = longPages.map((_, i) => ({
      id: `t${i + 1}_${subjects[i]}`,
      title: `${adjs[i]} ${places[i]}`,
      question: `How do ${subjects[i]} shape ${places[i]}?`,
      fromBook: false,
      page: i + 1,
      nodeIds: [`t${i + 1}_p1_${subjects[i]}`],
    }));
    const shaped = shapeParts(
      { topics: longTopics, nodes: longPages.map((_, i) => makeNode(i)), edges: [] },
      longPages,
      { bookTitle: "Long Chapter", language: "en-IN" },
    );
    expect(shaped.topics.length).toBeGreaterThanOrEqual(8);
    expect(shaped.topics.length).toBeLessThanOrEqual(12);
    expect(shaped.nodes.length).toBeLessThanOrEqual(24);
  });
});
