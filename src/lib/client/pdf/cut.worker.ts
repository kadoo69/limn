import { PDFDocument } from "pdf-lib";
import type { CutAnswer, CutAsk } from "./cut";
import { liftPages } from "./lift";

// Cutting a long book takes a second or two of hard work, so it happens away from the page.
let source: PDFDocument | null = null;

async function answer(ask: CutAsk): Promise<ArrayBuffer | null> {
  if (ask.op === "load") {
    source = await PDFDocument.load(ask.file, { updateMetadata: false });
    return null;
  }
  const part = await PDFDocument.create();
  if (ask.op === "cut") {
    if (!source) throw new Error("No file is open");
    for (const page of await liftPages(source, part, ask.pages)) part.addPage(page);
  } else {
    for (const jpeg of ask.photos) {
      const image = await part.embedJpg(jpeg);
      // A4 width, so the reader on the other side sees a page of an ordinary size.
      const height = (595 * image.height) / image.width;
      part.addPage([595, height]).drawImage(image, { x: 0, y: 0, width: 595, height });
    }
  }
  return new Uint8Array(await part.save()).buffer;
}

self.addEventListener("message", (event: MessageEvent<CutAsk & { id: number }>) => {
  const { id } = event.data;
  answer(event.data).then(
    (file) => {
      const done: CutAnswer = { id, file };
      self.postMessage(done, { transfer: file ? [file] : [] });
    },
    () => {
      const failed: CutAnswer = { id, failed: true };
      self.postMessage(failed);
    },
  );
});
