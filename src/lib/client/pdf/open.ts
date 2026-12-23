import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Lang } from "@/lib/types";
import { guessLanguage, titleFromFile, titleFromHeading, titleFromInfo } from "./guess";
import { contentsOf, type Entry, type OutlineItem } from "./outline";

/** Why a file could not be used. A "sealed" file opens, but its owner has locked its pages against copying. */
export class PdfError extends Error {
  constructor(readonly reason: "locked" | "sealed" | "broken") {
    super(reason);
  }
}

export interface OpenBook {
  pages: number;
  title: string;
  /** Null when the pages are pictures, so there are no letters to judge by. */
  language: Lang | null;
  contents: Entry[];
  /** Height over width of the first page. */
  shape: number;
  /** A small picture of a page. The newest request is drawn first, so a fast scroll is never behind. */
  face(page: number): Promise<Blob>;
  /** Forget a picture that is no longer on screen and not drawn yet. */
  skip(page: number): void;
  /** A page as a photo, for files that cannot be cut or are too heavy to send. */
  photo(page: number, longSide: number): Promise<Blob>;
  close(): void;
}

const FACE_WIDTH = 280;
const DRAWING_AT_ONCE = 2;
const MOST_HEADINGS = 1_500;

type Pdfjs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

// Scanned books often hold JPEG 2000 or JBIG2 pictures, which need these decoders. They are part of this build.
const DECODERS: Record<string, () => string> = {
  "openjpeg.wasm": () => new URL("pdfjs-dist/wasm/openjpeg.wasm", import.meta.url).href,
  "jbig2.wasm": () => new URL("pdfjs-dist/wasm/jbig2.wasm", import.meta.url).href,
  "qcms_bg.wasm": () => new URL("pdfjs-dist/wasm/qcms_bg.wasm", import.meta.url).href,
};

class LocalData {
  async fetch({ filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const where = DECODERS[filename];
    if (!where) throw new Error(`${filename} is not part of this build`);
    const response = await fetch(where());
    if (!response.ok) throw new Error(`${filename} did not load`);
    return new Uint8Array(await response.arrayBuffer());
  }
}

let ready: Promise<Pdfjs> | null = null;

function pdfjs(): Promise<Pdfjs> {
  ready ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((lib) => {
    lib.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
    return lib;
  });
  ready.catch(() => { ready = null; });
  return ready;
}

export async function openPdf(file: File): Promise<OpenBook> {
  const lib = await pdfjs();
  const task = lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    BinaryDataFactory: LocalData, useWorkerFetch: false, useSystemFonts: true, verbosity: lib.VerbosityLevel.ERRORS,
  });
  let pdf: PDFDocumentProxy;
  try {
    pdf = await task.promise;
  } catch (error) {
    void task.destroy();
    throw new PdfError(error instanceof Error && error.name === "PasswordException" ? "locked" : "broken");
  }
  try {
    const { info } = (await pdf.getMetadata()) as { info: { Title?: unknown; EncryptFilterName?: unknown } };
    if (info.EncryptFilterName) throw new PdfError("sealed");
    const first = (await pdf.getPage(1)).getViewport({ scale: 1 });
    return {
      pages: pdf.numPages,
      title: titleFromInfo(info.Title) || titleFromFile(file.name),
      language: guessLanguage(await sample(pdf)),
      contents: contentsOf(await headings(pdf, first.height), pdf.numPages),
      shape: Math.min(2, Math.max(0.5, first.height / first.width)),
      ...pictures(pdf),
      close: () => void task.destroy(),
    };
  } catch (error) {
    void task.destroy();
    throw error instanceof PdfError ? error : new PdfError("broken");
  }
}

/** Text from a few pages spread over the book, enough to tell its language. */
async function sample(pdf: PDFDocumentProxy): Promise<string> {
  const spots = new Set([0.04, 0.3, 0.6].map((share) => Math.min(pdf.numPages, 1 + Math.floor(pdf.numPages * share))));
  const texts = await Promise.all([...spots].map(async (n) => {
    const { items } = await (await pdf.getPage(n)).getTextContent();
    return items.map((item) => ("str" in item ? item.str : "")).join(" ");
  }));
  return texts.join("\n");
}

type RawHeading = Awaited<ReturnType<PDFDocumentProxy["getOutline"]>>[number];

async function headings(pdf: PDFDocumentProxy, height: number): Promise<OutlineItem[]> {
  let left = MOST_HEADINGS;
  const walk = async (raw: RawHeading[], depth: number): Promise<OutlineItem[]> => {
    const out: OutlineItem[] = [];
    for (const item of raw) {
      if (left-- <= 0) break;
      const children = depth < 2 ? await walk((item.items ?? []) as RawHeading[], depth + 1) : [];
      const place = await placeOf(pdf, item.dest, height);
      const title = titleFromHeading(item.title);
      if (place && title) out.push({ title, ...place, children });
      else out.push(...children);
    }
    return out;
  };
  try {
    return await walk((await pdf.getOutline()) ?? [], 0);
  } catch {
    return []; // A broken outline is the same as none: the pages can still be chosen by eye.
  }
}

async function placeOf(pdf: PDFDocumentProxy, dest: unknown, height: number): Promise<{ page: number; down: number } | null> {
  try {
    const place: unknown = typeof dest === "string" ? await pdf.getDestination(dest) : dest;
    if (!Array.isArray(place)) return null;
    const [ref, fit, a, b] = place as [unknown, { name?: string } | undefined, unknown, unknown];
    const index = typeof ref === "number" ? ref : await pdf.getPageIndex(ref as { num: number; gen: number });
    if (index < 0 || index >= pdf.numPages) return null;
    const top = fit?.name === "XYZ" ? b : fit?.name === "FitH" || fit?.name === "FitBH" ? a : null;
    const down = typeof top === "number" ? Math.min(1, Math.max(0, 1 - top / height)) : 0;
    return { page: index + 1, down };
  } catch {
    return null;
  }
}

function pictures(pdf: PDFDocumentProxy): Pick<OpenBook, "face" | "skip" | "photo"> {
  const done = new Map<number, Promise<Blob>>();
  const waiting: { page: number; draw: () => void }[] = [];
  let drawing = 0;

  const draw = async (page: number, scaleFor: (w: number, h: number) => number, quality: number): Promise<Blob> => {
    const proxy = await pdf.getPage(page);
    const plain = proxy.getViewport({ scale: 1 });
    const viewport = proxy.getViewport({ scale: scaleFor(plain.width, plain.height) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    await proxy.render({ canvas, viewport }).promise;
    proxy.cleanup();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    canvas.width = 0;
    if (!blob) throw new Error("The page could not be drawn");
    return blob;
  };

  const next = () => {
    while (drawing < DRAWING_AT_ONCE) {
      const job = waiting.pop();
      if (!job) return;
      drawing += 1;
      job.draw();
    }
  };

  return {
    face(page) {
      const known = done.get(page);
      if (known) return known;
      const picture = new Promise<Blob>((resolve, reject) => {
        waiting.push({
          page,
          draw: () => {
            draw(page, (w) => FACE_WIDTH / w, 0.8).then(resolve, reject).finally(() => {
              drawing -= 1;
              next();
            });
          },
        });
      });
      done.set(page, picture);
      next();
      return picture;
    },
    skip(page) {
      const at = waiting.findIndex((job) => job.page === page);
      if (at < 0) return;
      waiting.splice(at, 1);
      done.delete(page);
    },
    photo: (page, longSide) => draw(page, (w, h) => longSide / Math.max(w, h), 0.82),
  };
}
