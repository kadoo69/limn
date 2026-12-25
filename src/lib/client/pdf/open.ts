import type { PDFDocumentProxy } from "pdfjs-dist";
import type { PageEvidence } from "@/lib/flow";
import type { Lang } from "@/lib/types";
import { encodeCanvasFace, PAGE_FACE_WIDTH } from "../faceImage";
import { extractPagesEvidence, itemsFromPdfContent, titleAndAuthorFromPdfPage, type RawPdfPage } from "./evidence";
import { guessLanguage, pickTitleAndAuthor, titleFromHeading } from "./guess";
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
  /** Author read from the first page or PDF metadata, when present. */
  author?: string;
  /** True when title fell back to a junk file name or metadata because page 1 had no text layer. */
  titleFromJunk?: boolean;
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
  /** A page picture kept for the reader (~1100 px wide, at most 150 KB). */
  picture?(page: number): Promise<Blob | null>;
  /** Text-layer layout evidence for the chosen pages. */
  evidence?(pages: number[]): Promise<PageEvidence[]>;
  close(): void;
}

const FACE_WIDTH = 280;
const DRAWING_AT_ONCE = 2;
const MOST_HEADINGS = 1_500;
const OUTLINE_AT_ONCE = 24;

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
    const { info } = (await pdf.getMetadata()) as { info: { Title?: unknown; Author?: unknown; EncryptFilterName?: unknown } };
    if (info.EncryptFilterName) throw new PdfError("sealed");
    const firstPage = await pdf.getPage(1);
    const first = firstPage.getViewport({ scale: 1 });
    const [firstContent, sampled, outline] = await Promise.all([
      firstPage.getTextContent().catch(() => ({ items: [] })),
      sample(pdf),
      headings(pdf, first.height),
    ]);
    const page1Meta = titleAndAuthorFromPdfPage({
      page: 1,
      width: first.width,
      height: first.height,
      items: itemsFromPdfContent(firstContent.items, first.transform ?? []),
    });
    const picked = pickTitleAndAuthor({
      pageTitle: page1Meta.title,
      pageAuthor: page1Meta.author,
      metaTitle: info.Title,
      metaAuthor: info.Author,
      fileName: file.name,
    });
    return {
      pages: pdf.numPages,
      title: picked.title,
      author: picked.author,
      titleFromJunk: picked.fromJunk,
      language: guessLanguage(sampled),
      contents: contentsOf(outline, pdf.numPages),
      shape: Math.min(2, Math.max(0.5, first.height / first.width)),
      ...pictures(pdf),
      evidence: (pages) => readEvidence(pdf, pages),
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

interface PendingHeading {
  title: string;
  dest: unknown;
  place: { page: number; down: number } | null;
  children: PendingHeading[];
}

async function headings(pdf: PDFDocumentProxy, height: number): Promise<OutlineItem[]> {
  let left = MOST_HEADINGS;
  const pending: PendingHeading[] = [];
  const collect = (raw: RawHeading[], depth: number): PendingHeading[] => {
    const out: PendingHeading[] = [];
    for (const item of raw) {
      if (left-- <= 0) break;
      const children = depth < 2 ? collect((item.items ?? []) as RawHeading[], depth + 1) : [];
      const node: PendingHeading = { title: titleFromHeading(item.title), dest: item.dest, place: null, children };
      if (node.title && node.dest != null) pending.push(node);
      out.push(node);
    }
    return out;
  };
  const build = (nodes: PendingHeading[]): OutlineItem[] => {
    const out: OutlineItem[] = [];
    for (const node of nodes) {
      const children = build(node.children);
      if (node.place && node.title) out.push({ title: node.title, ...node.place, children });
      else out.push(...children);
    }
    return out;
  };
  try {
    const tree = collect((await pdf.getOutline()) ?? [], 0);
    // Resolve destinations concurrently so textbooks with hundreds of bookmarks do not stall on sequential worker IPC.
    let cursor = 0;
    await Promise.all(Array.from({ length: Math.min(OUTLINE_AT_ONCE, pending.length) }, async () => {
      while (cursor < pending.length) {
        const node = pending[cursor++];
        if (!node) return;
        node.place = await placeOf(pdf, node.dest, height);
      }
    }));
    return build(tree);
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

/** Reads text-layer positions for the chosen pages so joining and self-checks have layout proof. */
async function readEvidence(pdf: PDFDocumentProxy, pages: number[]): Promise<PageEvidence[]> {
  const rawPages: RawPdfPage[] = [];
  for (const pageNum of pages) {
    try {
      const proxy = await pdf.getPage(pageNum);
      const viewport = proxy.getViewport({ scale: 1 });
      const { items } = await proxy.getTextContent();
      rawPages.push({
        page: pageNum,
        width: viewport.width,
        height: viewport.height,
        items: itemsFromPdfContent(items, viewport.transform),
      });
    } catch {
      rawPages.push({ page: pageNum, width: 0, height: 0, items: [] });
    }
  }
  return extractPagesEvidence(rawPages);
}

function pictures(pdf: PDFDocumentProxy): Pick<OpenBook, "face" | "skip" | "photo" | "picture"> {
  const done = new Map<number, Promise<Blob>>();
  const waiting: { page: number; refs: number; draw: () => void }[] = [];
  const busy = new Map<number, Promise<unknown>>();
  let drawing = 0;

  // Serialize renders on the same page proxy so cleanup never interrupts a sibling render.
  const serial = <T>(page: number, work: () => Promise<T>): Promise<T> => {
    const prev = busy.get(page) ?? Promise.resolve();
    const next = prev.then(work, work);
    const tail = next.then(() => {}, () => {});
    busy.set(page, tail);
    void tail.then(() => {
      if (busy.get(page) === tail) busy.delete(page);
    });
    return next;
  };

  const draw = (page: number, scaleFor: (w: number, h: number) => number, quality: number): Promise<Blob> =>
    serial(page, async () => {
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
    });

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
      const at = waiting.findIndex((job) => job.page === page);
      if (at >= 0) {
        const job = waiting[at];
        if (job) {
          job.refs += 1;
          waiting.splice(at, 1);
          waiting.push(job);
        }
      }
      const known = done.get(page);
      if (known) return known;
      const picture = new Promise<Blob>((resolve, reject) => {
        waiting.push({
          page,
          refs: 1,
          draw: () => {
            draw(page, (w) => FACE_WIDTH / w, 0.8)
              .then(resolve, (error) => {
                if (done.get(page) === picture) done.delete(page);
                reject(error);
              })
              .finally(() => {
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
      const job = waiting[at];
      if (!job) return;
      job.refs -= 1;
      if (job.refs > 0) return;
      waiting.splice(at, 1);
      done.delete(page);
    },
    photo: (page, longSide) => draw(page, (w, h) => longSide / Math.max(w, h), 0.82),
    picture: (page) =>
      serial(page, async () => {
        const proxy = await pdf.getPage(page);
        const plain = proxy.getViewport({ scale: 1 });
        const scale = Math.min(3, PAGE_FACE_WIDTH / Math.max(1, plain.width));
        const viewport = proxy.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        try {
          await proxy.render({ canvas, viewport }).promise;
          proxy.cleanup();
          return await encodeCanvasFace(canvas);
        } catch {
          return null;
        } finally {
          canvas.width = 0;
        }
      }),
  };
}
