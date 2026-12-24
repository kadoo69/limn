import { PDFArray, PDFDocument, PDFName } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { numberedAsInFile, pagesFromText } from "@/lib/client/chapter";
import { Pace } from "@/lib/client/pace";
import { shareOut } from "@/lib/client/pdf/cut";
import { liftPages } from "@/lib/client/pdf/lift";
import { sameStretch } from "@/lib/graph/repeats";
import { askingTopic } from "@/lib/socratic/questions";
import { createSampleGraph } from "./fixture";

describe("adding a chapter", () => {
  it("takes only the chosen page, even when it links to every other page", async () => {
    const book = await PDFDocument.create();
    const pages = Array.from({ length: 30 }, (_, i) => {
      const page = book.addPage();
      page.drawText(`Page ${i + 1}`);
      return page;
    });
    const links = pages.slice(1).map((page) => book.context.register(book.context.obj({ Type: "Annot", Subtype: "Link", Rect: [0, 0, 9, 9], Dest: [page.ref, "Fit"] })));
    pages[0].node.set(PDFName.of("Annots"), PDFArray.withContext(book.context));
    links.forEach((link) => pages[0].node.Annots()!.push(link));

    const part = await PDFDocument.create();
    for (const page of await liftPages(await PDFDocument.load(await book.save()), part, [1])) part.addPage(page);
    const text = (await part.save({ useObjectStreams: false })).reduce((all, byte) => all + String.fromCharCode(byte), "");
    expect(text.match(/\/Type \/Page\b/g)).toHaveLength(1);
  });

  it("shares pages out in order, in files that finish together", () => {
    for (let count = 1; count <= 60; count += 1) {
      const pages = Array.from({ length: count }, (_, i) => i + 1);
      const piles = shareOut(pages);
      expect(piles.flat()).toEqual(pages);
      expect(Math.max(...piles.map((p) => p.length))).toBeLessThanOrEqual(Math.max(3, Math.ceil(count / 3)));
    }
    expect(shareOut(Array.from({ length: 24 }, (_, i) => i)).map((p) => p.length)).toEqual([4, 8, 8, 4]);
  });

  it("asks often at first, and never more than the server answers", () => {
    const pace = new Pace();
    const asked: number[] = [];
    for (let now = 0; now < 40 * 60_000; now = asked[asked.length - 1]) asked.push(now + pace.next(now));
    expect(asked[100]).toBe(60_000);
    asked.forEach((at, i) => expect((asked[i + 300] ?? Infinity) - at).toBeGreaterThan(10 * 60_000));
  });

  it("cuts pasted text that has no blank lines", () => {
    const pages = pagesFromText("One line of a long chapter that never leaves a gap.\n".repeat(1_800));
    expect(pages.length).toBeGreaterThan(20);
    expect(Math.max(...pages.map((p) => p.text.length))).toBeLessThanOrEqual(3_000);
  });

  it("shows the page numbers of the reader's own file", () => {
    const book = createSampleGraph();
    const numbers = book.pages.map((_, i) => 61 + i);
    const shown = numberedAsInFile(book, numbers);
    expect(shown.pages.map((p) => p.page)).toEqual(numbers);
    shown.nodes.forEach((n, i) => expect(n.pageNumber).toBe(book.nodes[i].pageNumber === null ? null : book.nodes[i].pageNumber! + 60));
  });

  it("keeps a question to one stretch of the chapter", () => {
    const [node] = createSampleGraph().nodes;
    const at = (pageNumber: number) => ({ ...node, id: `n${pageNumber}`, pageNumber });
    expect(sameStretch([at(1), at(2), at(13)]).map((n) => n.pageNumber)).toEqual([1, 2]);
  });

  it("asks by the subject when the opening question tells a point", () => {
    const points = [
      { title: "Largest planet", keyMechanism: "Jupiter is the largest planet." },
      { title: "Its storm", keyMechanism: "The red spot is a storm wider than the Earth." },
    ];
    const ask = (question: string) => askingTopic({ title: "The giant planets", question }, points, "en-IN");
    expect(ask("Why is Jupiter the largest planet?")).toBe("What does the text say about The giant planets?");
    expect(ask("What did you learn about the giant planets?")).toBe("What did you learn about the giant planets?");
  });
});
