import { PDFArray, PDFDocument, PDFName } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { pagesFromText } from "@/lib/client/chapter";
import { liftPages } from "@/lib/client/pdf/lift";
import { askingTopic } from "@/lib/socratic/questions";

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

  it("cuts pasted text that has no blank lines", () => {
    const pages = pagesFromText("One line of a long chapter that never leaves a gap.\n".repeat(1_800));
    expect(pages.length).toBeGreaterThan(20);
    expect(Math.max(...pages.map((p) => p.text.length))).toBeLessThanOrEqual(3_000);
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
