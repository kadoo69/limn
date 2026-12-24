import { PDFName, type PDFDocument, type PDFPage } from "pdf-lib";

/** Links, form fields and article threads point at other pages, and copying follows them and takes those pages along. */
const LEADS_AWAY = ["Annots", "B", "AA"].map((key) => PDFName.of(key));

/** Copies the chosen pages into a new file, and nothing else from the book. */
export async function liftPages(source: PDFDocument, into: PDFDocument, numbers: number[]): Promise<PDFPage[]> {
  const pages = source.getPages();
  for (const n of numbers) for (const key of LEADS_AWAY) pages[n - 1].node.delete(key);
  return into.copyPages(source, numbers.map((n) => n - 1));
}
