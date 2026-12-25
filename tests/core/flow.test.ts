import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { breathsOf } from "@/lib/client/aloud";
import { numberedAsInFile, sentencesOf } from "@/lib/client/chapter";
import { MAX_PAGE_FACE_BYTES } from "@/lib/client/faceImage";
import { placeWords, type HardWord } from "@/lib/client/hardWords";
import { readLast, keepLast } from "@/lib/client/lastRead";
import { layOut } from "@/lib/client/pageLayout";
import {
  extractPagesEvidence,
  itemsFromPdfContent,
  titleAndAuthorFromPdfPage,
  type RawPdfItem,
  type RawPdfPage,
} from "@/lib/client/pdf/evidence";
import { isJunkTitle, pickTitleAndAuthor, titleAndAuthorFromPage } from "@/lib/client/pdf/guess";
import { keepPlace, readPlace } from "@/lib/client/place";
import { Reader } from "@/lib/client/reader";
import { keepStop, lastTime, readStop } from "@/lib/client/readOn";
import { remake, remapReadingMarks } from "@/lib/client/remake";
import { partsOf } from "@/lib/client/sittings";
import { checkStickies, keepStickies, readMargins } from "@/lib/client/stickies";
import { dropBook, keepBook, keepPageFace, keepPageFaces, readBook, readPageFace } from "@/lib/client/storage";
import { readAloneHighlights, writeAloneHighlights } from "@/lib/client/togetherKept";
import { growTree } from "@/lib/client/tree";
import {
  checkPageWords,
  frontMatterOf,
  joinPages,
  PAGE_CHECK_NOTICE,
  type PageEvidence,
} from "@/lib/flow";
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
    expect(joined[5].text).toContain("the parish bellrope, as for a fire");
    expect(joined[6].text).toContain("Seville and Granada, from time to time");

    const expectedWords = collapseHyphenPairs(wordsOf(book.pages), [
      ["impor-", "tant", "important"],
      ["bell-", "rope,", "bellrope,"],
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
        { kind: "text", text: "सच्चा अभ्यास धीरे जीवन बदलता है।" },
      ]),
    ];

    const joined = joinPages(hindi);
    expect(joined.map((p) => p.page)).toEqual([1, 2, 4]);
    expect(joined[0].text).toBe("अभ्यास का बल\n\nअभ्यास से मनुष्य के भीतर एक स्थायी प्रवृत्ति बनती है।");
    expect(joined[1].text).toBe("पुस्तकालय में अनेक ग्रंथ रखे हैं।\n\nइस विशाल पुस्तकालय में वह धीरे-धीरे पढ़ने लगा।");
    expect(joined[2].text).toBe("निष्कर्ष\n\nसच्चा अभ्यास धीरे जीवन बदलता है।");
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

  it("strips repeating running heads and page numbers only when they repeat on 3+ pages", () => {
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

    // Fewer than 3 pages must not strip a heading.
    const shortFile = joinPages([
      { page: 1, text: "Walden\n\nPage one sentence.\n\n1" },
      { page: 2, text: "Walden\n\nPage two sentence.\n\n2" },
    ]);
    expect(shortFile[0].text).toContain("Walden");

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
      expect(part.topic.nodeIds.length).toBeGreaterThanOrEqual(2);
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

  it("joins across page ends by layout evidence and keeps capital-letter continuations without evidence", () => {
    const pages: BookPage[] = [
      { page: 1, text: "He walked straight to the river." },
      { page: 2, text: "Thoreau stopped by the shore to watch." },
      { page: 3, text: "A fresh indented paragraph starts here." },
    ];
    const evidence: PageEvidence[] = [
      { page: 1, words: [], columns: [{ firstIndented: false, lastFull: true }] },
      { page: 2, words: [], columns: [{ firstIndented: false, lastFull: true }] },
      { page: 3, words: [], columns: [{ firstIndented: true, lastFull: false }] },
    ];
    const withEvidence = joinPages(pages, evidence);
    expect(withEvidence.map((p) => p.page)).toEqual([1, 3]);
    expect(withEvidence[0].text).toBe(
      "He walked straight to the river. Thoreau stopped by the shore to watch.",
    );
    expect(withEvidence[1].text).toBe("A fresh indented paragraph starts here.");

    // Short last line with a full stop ends the paragraph even when next page is unindented.
    const shortFoot = joinPages(pages.slice(0, 2), [
      { page: 1, words: [], columns: [{ firstIndented: false, lastFull: false }] },
      { page: 2, words: [], columns: [{ firstIndented: false, lastFull: false }] },
    ]);
    expect(shortFoot).toHaveLength(2);

    // Without layout evidence, a capital letter at the top of a page (pronoun "I", German noun) still joins.
    const fallback = joinPages([
      { page: 1, text: "At earliest dawn before the village woke" },
      { page: 2, text: "I walked through the" },
      { page: 3, text: "Wald und sah den stillen See." },
    ]);
    expect(fallback).toHaveLength(1);
    expect(fallback[0].text).toBe("At earliest dawn before the village woke I walked through the Wald und sah den stillen See.");
  });

  it("extracts PDF column evidence, running-head exclusion, and soft hyphens to join column breaks", () => {
    const lineItem = (str: string, x: number, y: number, width: number, height = 10): RawPdfItem => ({
      str,
      x,
      y,
      width,
      height,
    });
    const makeTwoColPage = (page: number, col2Indented: boolean): RawPdfPage => ({
      page,
      width: 600,
      height: 800,
      items: [
        lineItem("Walden ", 50, 28, 42, 9),
        lineItem(String(page), 528, 28, 12, 9),
        lineItem("Left ", 50, 100, 26),
        lineItem(["column opens with a clear line", "margin starts on another thought", "side of the last sheet begins"][page - 1], 76, 100, 184),
        lineItem("and keeps running across the full", 50, 114, 210),
        lineItem("width of the left column with care", 50, 128, 210),
        lineItem("until the last line ends full.", 50, 142, 206),
        lineItem("Right column picks up after soft\u00AD", col2Indented ? 356 : 330, 100, col2Indented ? 184 : 210),
        lineItem("ware and keeps going right along", 330, 114, 210),
        lineItem("through the rest of the second", 330, 128, 210),
        lineItem(page === 1 ? "column ends with page\u00AD" : "column ending short.", 330, 142, 110),
        lineItem(String(page), 285, 768, 12, 9),
      ],
    });

    const converted = itemsFromPdfContent(
      [{ str: "Hello", transform: [10, 0, 0, 10, 50, 700], width: 30, height: 10 }],
      [1, 0, 0, -1, 0, 800],
    );
    expect(converted[0]).toMatchObject({ str: "Hello", x: 50, y: 100, width: 30, height: 10 });

    const ev = extractPagesEvidence([
      makeTwoColPage(1, false),
      makeTwoColPage(2, true),
      makeTwoColPage(3, false),
    ]);
    expect(ev[0].columns).toHaveLength(2);
    expect(ev[0].columns[0].lastFull).toBe(true);
    expect(ev[0].columns[1].firstIndented).toBe(false);
    expect(ev[1].columns[1].firstIndented).toBe(true);
    expect(ev[0].words).toContain("Left");
    expect(ev[0].words).toContain("column");
    expect(ev[0].words).not.toContain("Walden");
    expect(ev[0].softHyphens).toContainEqual(["soft", "ware"]);
    expect(ev[0].softHyphens).toContainEqual(["page", "left"]);

    // A 1-line indented final page still detects firstIndented from the document margin.
    const shortEnd = extractPagesEvidence([
      {
        page: 1,
        width: 500,
        height: 700,
        items: [
          lineItem("First body line full width here", 60, 100, 360),
          lineItem("Second body line full width here", 60, 114, 360),
          lineItem("Third body line full width here", 60, 128, 360),
          lineItem("Fourth body line ends full.", 60, 142, 355),
        ],
      },
      {
        page: 2,
        width: 500,
        height: 700,
        items: [lineItem("Short indented final paragraph.", 84, 100, 180)],
      },
    ]);
    expect(shortEnd[1].columns[0].firstIndented).toBe(true);

    const joinedCol = joinPages(
      [
        makePage(1, [
          {
            kind: "text",
            text: "Left column opens with a clear line and keeps running across the full width of the left column with care until the last line ends full.",
          },
          {
            kind: "text",
            text: "Right column picks up after software and keeps going right along through the rest of the second column ending short.",
          },
        ]),
      ],
      [ev[0]],
    );
    expect(joinedCol[0].blocks).toHaveLength(1);
    expect(joinedCol[0].text).toContain("until the last line ends full. Right column picks up");
  });

  it("strips near-twin, alternating left/right, and 3-in-a-row running heads while keeping lone headings", () => {
    const spread: BookPage[] = [
      makePage(1, [
        { kind: "heading", level: 1, text: "Walden" },
        { kind: "text", text: "Opening page body." },
      ]),
      { page: 2, text: "2 Walden\n\nEven page two body." },
      makePage(3, [
        { kind: "heading", level: 2, text: "Economy" },
        { kind: "text", text: "Odd page three body." },
      ]),
      { page: 4, text: "4 Walden\n\nEven page four body." },
      { page: 5, text: "Economy 5\n\nOdd page five body." },
      // Scan typo differs by one letter ("WaIden") and must still match.
      { page: 6, text: "6 WaIden\n\nEven page six body." },
      { page: 7, text: "Economy 7\n\nOdd page seven body." },
      { page: 8, text: "8 Walden\n\nEven page eight body." },
      { page: 9, text: "Economy 9\n\nOdd page nine body." },
    ];
    const cleanSpread = joinPages(spread);
    expect(cleanSpread[0].text).toContain("Walden");
    expect(cleanSpread[2].text).toContain("Economy");
    for (const p of cleanSpread.slice(1)) {
      expect(p.text).not.toContain("Walden");
      expect(p.text).not.toContain("WaIden");
      if (p.page !== 3) expect(p.text).not.toContain("Economy");
    }

    // 20 pages: 3 in a row (under 1/5) is stripped; 3 scattered (under 1/5) and lone headings stay.
    const words = "river stone lamp orchard winter ladder copper violin harbour meadow thunder basket candle mirror garden saddle feather anchor pepper window".split(" ");
    const lines = words.map((word, i) => `The ${word} was mentioned once by ${words[(i * 7 + 3) % 20]} people and then forgotten.`);
    const twenty: BookPage[] = Array.from({ length: 20 }, (_, i) => {
      const page = i + 1;
      if (page >= 4 && page <= 6) return { page, text: `Appendix Run\n\n${lines[i]}` };
      if (page === 2 || page === 9 || page === 16) return { page, text: `Rare Repeat\n\n${lines[i]}` };
      if (page === 12) return { page, text: `Unique Heading\n\n${lines[i]}` };
      return { page, text: `${lines[i]}` };
    });
    const cleanTwenty = joinPages(twenty);
    expect(cleanTwenty.find((p) => p.page === 5)?.text).not.toContain("Appendix Run");
    expect(cleanTwenty.find((p) => p.page === 9)?.text).toContain("Rare Repeat");
    expect(cleanTwenty.find((p) => p.page === 12)?.text).toContain("Unique Heading");
  });

  it("resolves hyphens in exact order: joined, hyphenated, soft hyphen, both halves, else join", () => {
    const pages: BookPage[] = [
      { page: 1, text: "We saw sunlight, sun-light, sun, light, well\u2010known, foot, path, self, made, and bell here.\n\nStep one tests sun-" },
      { page: 2, text: "light before step two tests well-" },
      { page: 3, text: "known before step three tests foot-" },
      { page: 4, text: "path before step four tests self-" },
      { page: 5, text: "made before step five tests bell-" },
      { page: 6, text: "rope at the end." },
    ];
    const evidence: PageEvidence[] = [
      {
        page: 2,
        words: [],
        columns: [{ firstIndented: false, lastFull: true }],
        softHyphens: [["well", "known"]],
      },
      {
        page: 3,
        words: [],
        columns: [{ firstIndented: false, lastFull: true }],
        softHyphens: [["foot", "path"]],
      },
    ];
    const joined = joinPages(pages, evidence);
    const body = joined[0].text;
    expect(body).toContain("Step one tests sunlight");
    expect(body).toContain("step two tests well-known");
    expect(body).toContain("step three tests footpath");
    expect(body).toContain("step four tests self-made");
    expect(body).toContain("step five tests bellrope");
  });

  it("keeps Document AI footnotes at page end so prose joins next page, and ignores marks in speech and hard words", () => {
    const layout1 = buildPageLayout([
      { layout_tag: "paragraph", text: "The parish<sup>1</sup> bell-rope, area 4 cm<sup>2</sup> and x<sup>2</sup>, is pulled", reading_order: 1 },
      { layout_tag: "footnote", text: "¹ Concord church bell.", reading_order: 2 },
    ]);
    expect(layout1.text).toContain("area 4 cm2 and x2");
    const layoutSup = buildPageLayout([
      { layout_tag: "paragraph", text: "The parish¹ bell-rope, area 4 cm² and x², is pulled", reading_order: 1 },
      { layout_tag: "footnote", text: "¹ Concord church bell.", reading_order: 2 },
    ]);
    const joined = joinPages([
      { page: 1, text: layoutSup.text, blocks: layoutSup.blocks },
      { page: 2, text: "whenever a fire breaks out [1] in town.²" },
    ]);
    expect(joined).toHaveLength(1);
    expect(joined[0].blocks?.map((b) => b.kind)).toEqual(["text", "note"]);
    expect(joined[0].text).toContain("is pulled whenever a fire breaks out [1] in town.²");
    expect(sentencesOf("First sentence.[1] Second sentence.")).toEqual(["First sentence.[1] ", "Second sentence."]);

    const sampleBook: BookGraph = {
      id: "own-notes",
      title: "Notes Test",
      chapter: "Notes Test",
      sourceType: "pdf",
      mapAuthor: "test",
      language: "en-IN",
      pages: joined,
      nodes: [
        {
          id: "n1",
          title: "Parish bell",
          summary: "The bell rings for fire.",
          keyMechanism: "The bell rings for fire.",
          commonMisconception: "",
          verbatimPassage: "The parish¹ bell-rope, area 4 cm² and x², is pulled",
          pageNumber: 1,
          grounded: true,
          depth: 0,
          questions: { open: "Q?", narrower: "Q?", devil: "Q?", fresh: "Q?" },
        },
      ],
      edges: [],
      droppedUngroundedCount: 0,
    };
    const laid = layOut(sampleBook);
    expect(laid.map((b) => b.kind)).toEqual(["text", "note"]);
    const spoken = breathsOf(laid).map((b) => b.text).join(" ");
    expect(spoken).toBe("The parish bell-rope, area 4 cm² and x², is pulled whenever a fire breaks out in town.");
    expect(spoken).not.toContain("Concord church bell");

    const parts = partsOf(sampleBook);
    const words: HardWord[] = [
      { page: 1, term: "¹", en: "note", hi: "" },
      { page: 1, term: "[1]", en: "note", hi: "" },
      { page: 1, term: "parish¹", en: "town district", hi: "" },
    ];
    const placed = [...placeWords(parts, words).values()].flat();
    expect(placed).toHaveLength(1);
    expect(placed[0].word.term).toBe("parish");
  });

  it("checks text-layer word order at 97% and renders page warnings as silent notes", () => {
    const hundred = Array.from({ length: 100 }, (_, i) => `word${i}`);
    expect(checkPageWords(hundred, hundred.join(" "))).toMatchObject({ ratio: 1, below: false });
    expect(checkPageWords(hundred, hundred.slice(0, 98).join(" "))).toMatchObject({ ratio: 0.98, below: false });
    expect(checkPageWords(hundred, hundred.slice(0, 96).join(" "))).toMatchObject({ ratio: 0.96, below: true });
    expect(checkPageWords(hundred, [...hundred.slice(50), ...hundred.slice(0, 50)].join(" ")).below).toBe(true);
    expect(checkPageWords([], "anything")).toMatchObject({ ratio: 1, below: false });
    expect(checkPageWords(["ﬁrst", "ﬂower", "diﬀerent"], "first flower different")).toMatchObject({ ratio: 1, below: false });

    const warnedPages = joinPages([{ page: 1, text: "A short verified line.", warning: PAGE_CHECK_NOTICE }]);
    expect(warnedPages[0].warning).toBe(PAGE_CHECK_NOTICE);
    expect(warnedPages[0].text).toBe("A short verified line.");

    const warnedBook: BookGraph = {
      id: "own-warn",
      title: "Warn Test",
      chapter: "Warn Test",
      sourceType: "pdf",
      mapAuthor: "test",
      language: "en-IN",
      pages: warnedPages,
      nodes: [],
      edges: [],
      droppedUngroundedCount: 0,
    };
    const laid = layOut(warnedBook);
    expect(laid).toHaveLength(2);
    expect(laid[1]).toMatchObject({ kind: "note", words: 0 });
    expect(laid[1].rows[0][0].sentences).toEqual([PAGE_CHECK_NOTICE]);
    expect(breathsOf(laid).map((b) => b.text).join(" ")).toBe("A short verified line.");
  });

  it("stores page pictures in IndexedDB under 150 KB, serves Reader.pageFace, drops on remove, and survives full disk", async () => {
    const entries = new Map<string, unknown>();
    let quotaFull = false;
    const fakeIdb = {
      open: () => {
        const req: {
          result: unknown;
          error: unknown;
          onupgradeneeded: (() => void) | null;
          onsuccess: (() => void) | null;
          onerror: (() => void) | null;
        } = {
          result: null,
          error: null,
          onupgradeneeded: null,
          onsuccess: null,
          onerror: null,
        };
        const db = {
          objectStoreNames: { contains: () => true },
          createObjectStore: () => ({}),
          close: () => {},
          transaction: () => {
            let failed = false;
            const tx: {
              error: unknown;
              oncomplete: (() => void) | null;
              onerror: (() => void) | null;
              onabort: (() => void) | null;
              objectStore: () => unknown;
            } = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore: () => ({
                put: (value: { id: string }) => {
                  if (quotaFull) {
                    failed = true;
                    tx.error = new DOMException("Disk full", "QuotaExceededError");
                    return;
                  }
                  entries.set(value.id, value);
                },
                get: (key: string) => ({ result: entries.get(key) }),
                delete: (key: string | { lower?: string; upper?: string }) => {
                  if (typeof key === "string") {
                    entries.delete(key);
                  } else if (key && typeof key.lower === "string" && typeof key.upper === "string") {
                    for (const k of [...entries.keys()]) {
                      if (k >= key.lower && k <= key.upper) entries.delete(k);
                    }
                  }
                },
                getAllKeys: () => {
                  const keyReq: { result: string[]; onsuccess: (() => void) | null } = {
                    result: [...entries.keys()],
                    onsuccess: null,
                  };
                  queueMicrotask(() => keyReq.onsuccess?.());
                  return keyReq;
                },
              }),
            };
            queueMicrotask(() =>
              queueMicrotask(() => {
                if (failed) tx.onerror?.();
                else tx.oncomplete?.();
              }),
            );
            return tx;
          },
        };
        req.result = db;
        queueMicrotask(() => {
          req.onupgradeneeded?.();
          req.onsuccess?.();
        });
        return req;
      },
    };

    const storageMap = new Map<string, string>();
    const fakeStorage = {
      get length() {
        return storageMap.size;
      },
      clear: () => storageMap.clear(),
      getItem: (key: string) => storageMap.get(key) ?? null,
      key: (i: number) => [...storageMap.keys()][i] ?? null,
      removeItem: (key: string) => storageMap.delete(key),
      setItem: (key: string, value: string) => storageMap.set(key, String(value)),
    };

    const restoreIdb = swapGlobal("indexedDB", fakeIdb);
    const restoreLs = swapGlobal("localStorage", fakeStorage);
    try {
      const small = new Blob([new Uint8Array(1024)], { type: "image/jpeg" });
      const oversized = new Blob([new Uint8Array(MAX_PAGE_FACE_BYTES + 1)], { type: "image/jpeg" });
      const baseBook: BookGraph = {
        id: "own-face-1",
        title: "Face Book",
        chapter: "Face Book",
        sourceType: "pdf",
        mapAuthor: "test",
        language: "en-IN",
        pages: [{ page: 1, text: "Page one." }],
        nodes: [],
        edges: [],
        droppedUngroundedCount: 0,
      };

      expect(await keepPageFaces(baseBook.id, [[1, small], [2, small]])).toBe(true);
      expect(await keepPageFace(baseBook.id, 3, oversized)).toBe(false);

      const reader = new Reader(baseBook);
      const got = await reader.pageFace(1);
      expect(got?.size).toBe(1024);
      expect(await new Reader({ ...baseBook, sourceType: "sample" }).pageFace(1)).toBeNull();
      expect(await new Reader({ ...baseBook, sourceType: "text" }).pageFace(1)).toBeNull();

      dropBook(baseBook.id);
      expect(await readPageFace(baseBook.id, 1)).toBeNull();

      quotaFull = true;
      expect(await keepPageFaces(baseBook.id, [[1, small]])).toBe(false);
    } finally {
      restoreIdb();
      restoreLs();
    }
  });

  it("prefers first-page title and author over junk file names and PDF metadata", () => {
    const fromPage = pickTitleAndAuthor({
      pageTitle: "Walden",
      pageAuthor: "Henry David Thoreau",
      metaTitle: "Microsoft Word - final2.docx",
      metaAuthor: "Microsoft Office User",
      fileName: "scan0012.pdf",
    });
    expect(fromPage).toEqual({ title: "Walden", author: "Henry David Thoreau", fromJunk: false });

    const scanned = pickTitleAndAuthor({
      metaTitle: "Microsoft Word - final2.docx",
      fileName: "scan0012.pdf",
    });
    expect(scanned).toEqual({ title: "Scan0012", author: "", fromJunk: true });

    const pdfMeta = titleAndAuthorFromPdfPage({
      page: 1,
      width: 600,
      height: 800,
      items: [
        { str: "Walden", x: 180, y: 120, width: 120, height: 22 },
        { str: "H. D. Thoreau", x: 180, y: 152, width: 120, height: 12 },
        { str: "I see young men, my townsmen, whose misfortune it is to have inherited farms.", x: 60, y: 220, width: 420, height: 10 },
      ],
    });
    expect(pdfMeta).toEqual({ title: "Walden", author: "H. D. Thoreau" });
    expect(isJunkTitle("Untitled Document")).toBe(true);
    expect(isJunkTitle("TeX output 2024.05.01:1234")).toBe(true);

    const blockMeta = titleAndAuthorFromPage(loadFixture("book.json").pages[0]);
    expect(blockMeta).toEqual({ title: "Where I Lived", author: "" });
  });

  it("remakes an older stored book without resending and keeps places, highlights, and notes on their sentences", () => {
    const raw = loadFixture("book.json");
    const oldBook: BookGraph = {
      ...raw,
      title: "scan0012.pdf",
      pages: raw.pages.map((p) => ({
        page: p.page,
        text: `Walden ${p.page}\n\n${p.text}\n\n${p.page}`,
      })),
    };

    const storageMap = new Map<string, string>();
    const fakeStorage = {
      get length() {
        return storageMap.size;
      },
      clear: () => storageMap.clear(),
      getItem: (key: string) => storageMap.get(key) ?? null,
      key: (i: number) => [...storageMap.keys()][i] ?? null,
      removeItem: (key: string) => storageMap.delete(key),
      setItem: (key: string, value: string) => storageMap.set(key, String(value)),
    };
    const restoreLs = swapGlobal("localStorage", fakeStorage);
    try {
      const kept = keepBook(oldBook);
      expect(kept).not.toBeNull();
      const stored = kept!;
      const oldParts = partsOf(stored);
      const oldSentences = oldParts.flatMap((part) =>
        part.blocks.flatMap((block) =>
          block.rows.flat().flatMap((cell) =>
            cell.sentences.map((text, idx) => ({
              partId: part.topic.id,
              cellKey: cell.key,
              cellText: cell.sentences.join(""),
              at: `${cell.key}/${idx}`,
              text: text.trim(),
              page: block.page,
            })),
          ),
        ),
      );
      const splitSent = oldSentences.find((s) => s.text.includes("legislative halls must have new"))!;
      const intactSent = oldSentences.find((s) => s.text.includes("The mass of men lead lives of quiet desperation."))!;
      const headSent = oldSentences.find((s) => s.text === "Walden 2")!;

      keepStop(stored.id, { part: splitSent.partId, sentence: splitSent.at });
      keepPlace(stored.id, splitSent.partId);
      keepLast({
        bookId: stored.id,
        title: stored.title,
        author: "",
        lang: stored.language,
        line: splitSent.text,
        page: splitSent.page,
        next: false,
      });
      const quote = "quiet desperation";
      const qStart = intactSent.cellText.indexOf(quote);
      writeAloneHighlights(stored.id, [
        { id: "h-keep", cell: intactSent.cellKey, start: qStart, end: qStart + quote.length, quote },
        { id: "h-drop", cell: headSent.cellKey, start: 0, end: 8, quote: "Walden 2" },
      ]);
      keepStickies(stored.id, [
        { id: "s-split", at: splitSent.at, line: splitSent.text, text: "Split across page break", tint: 0 },
        { id: "s-keep", at: intactSent.at, line: intactSent.text, text: "Core quote", tint: 1 },
        { id: "s-drop", at: headSent.at, line: headSent.text, text: "On running head", tint: 2 },
      ]);

      const remade = remake(stored);
      expect(remade.title).toBe("Where I Lived");
      expect(remade.pages.map((p) => p.text).join("\n")).not.toContain("Walden 2");
      expect(remade.pages[1].text).toContain("legislative halls must have new coats, coats to change");
      expect(readBook(stored.id)?.title).toBe("Where I Lived");

      const newParts = partsOf(remade);
      expect(newParts.length).toBeGreaterThanOrEqual(3);
      expect(newParts.length).toBeLessThanOrEqual(4);

      const resumed = lastTime(remade, newParts, readStop(stored.id));
      expect(resumed).not.toBeNull();
      expect(resumed?.line).toContain("legislative halls must have new coats, coats to change");
      expect(newParts.some((p) => p.topic.id === readPlace(stored.id))).toBe(true);
      expect(readLast()?.title).toBe("Where I Lived");

      const highlights = readAloneHighlights(stored.id);
      expect(highlights.map((h) => h.id)).toEqual(["h-keep"]);
      const newCells = new Map(
        newParts.flatMap((p) => p.blocks).flatMap((b) => b.rows.flat()).map((c) => [c.key, c.sentences.join("")]),
      );
      expect(newCells.get(highlights[0].cell)?.slice(highlights[0].start, highlights[0].end)).toBe(quote);

      const margins = readMargins(remade, newParts);
      expect(margins.notes.map((n) => n.id)).toEqual(["s-keep", "s-split"]);
      expect(checkStickies(newParts, margins.notes)).toHaveLength(2);

      // Even without a stop sentence, place still survives when the old part began with a stripped running head.
      const placeOnly = remapReadingMarks(stored, remade, {
        stop: null,
        place: splitSent.partId,
        lastRead: null,
        highlights: [
          { id: "h-hyphen", cell: splitSent.cellKey, start: 0, end: 15, quote: "the most impor-" },
        ],
        notes: [],
      });
      expect(newParts.some((p) => p.topic.id === placeOnly.place)).toBe(true);
      expect(placeOnly.highlights[0]?.quote).toBe("the most important");
    } finally {
      restoreLs();
    }
  });
});

function swapGlobal(name: "localStorage" | "indexedDB", value: unknown): () => void {
  const prev = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  return () => {
    if (prev) Object.defineProperty(globalThis, name, prev);
    else delete (globalThis as Record<string, unknown>)[name];
  };
}
