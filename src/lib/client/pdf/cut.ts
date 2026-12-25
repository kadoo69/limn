import { PARTS_AT_ONCE } from "../pace";
import type { OpenBook } from "./open";

export type CutAsk =
  | { op: "load"; file: ArrayBuffer }
  | { op: "cut"; pages: number[] }
  | { op: "bind"; photos: ArrayBuffer[] };
export type CutAnswer = { id: number; file: ArrayBuffer | null } | { id: number; failed: true };

/** Some of the chapter's pages as one small file. `at` holds their places in the chapter, from 1. */
export interface Slice { at: number[]; file: Blob }
export interface Page { at: number; number: number }

// Document AI takes 20 pages and 4 MB in one request. The margin leaves room for the form around the file.
const MOST_PAGES = 20;
const FIRST_PAGES = 4;
const FEWEST_PAGES = 3;
const MOST_BYTES = 4 * 1024 * 1024 - 64 * 1024;
/** Pages heavier than this are cheaper to send as a photo than as they are. */
const HEAVY_PAGE = 600 * 1024;
const PHOTO_SIDE = 2_000;

/**
 * Shares the pages out so that the files being read side by side finish together. The opening pages of a long
 * chapter go in a small file of their own, so there is something to read long before the rest is done.
 */
export function shareOut<T>(pages: T[]): T[][] {
  const share = Math.min(MOST_PAGES, Math.max(FEWEST_PAGES, Math.ceil(pages.length / PARTS_AT_ONCE)));
  const piles = [pages.slice(0, Math.min(share, FIRST_PAGES))];
  for (let at = piles[0].length; at < pages.length; at += share) piles.push(pages.slice(at, at + share));
  return piles;
}

class Knife {
  private worker = new Worker(new URL("./cut.worker.ts", import.meta.url), { type: "module" });
  private asks = new Map<number, { resolve: (file: ArrayBuffer | null) => void; reject: (error: Error) => void }>();
  private count = 0;
  private closed = false;
  private readonly onAbort = () => this.close();

  constructor(private readonly signal: AbortSignal) {
    this.worker.addEventListener("message", ({ data }: MessageEvent<CutAnswer>) => {
      const ask = this.asks.get(data.id);
      this.asks.delete(data.id);
      if ("failed" in data) ask?.reject(new Error("The file could not be cut"));
      else ask?.resolve(data.file);
    });
    this.worker.addEventListener("error", () => this.close());
    this.worker.addEventListener("messageerror", () => this.close());
    if (signal.aborted) this.close();
    else signal.addEventListener("abort", this.onAbort, { once: true });
  }

  get isClosed() {
    return this.closed;
  }

  ask(ask: CutAsk, transfer: Transferable[] = []): Promise<ArrayBuffer | null> {
    // A terminated worker ignores postMessage, so reject immediately instead of hanging forever.
    if (this.closed) return Promise.reject(new Error("The cutting stopped"));
    const id = (this.count += 1);
    return new Promise((resolve, reject) => {
      this.asks.set(id, { resolve, reject });
      try {
        this.worker.postMessage({ ...ask, id }, transfer);
      } catch (error) {
        this.asks.delete(id);
        reject(error instanceof Error ? error : new Error("The file could not be cut"));
      }
    });
  }

  async file(ask: CutAsk, transfer: Transferable[] = []): Promise<Blob> {
    const file = await this.ask(ask, transfer);
    if (!file) throw new Error("The file could not be cut");
    return new Blob([file], { type: "application/pdf" });
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.signal.removeEventListener("abort", this.onAbort);
    this.worker.terminate();
    for (const ask of this.asks.values()) ask.reject(new Error("The cutting stopped"));
    this.asks.clear();
  }
}

async function bind(knife: Knife, photos: { at: number; photo: Blob }[]): Promise<Slice[]> {
  const piles: { at: number; photo: Blob }[][] = [];
  let weight = 0;
  for (const page of photos) {
    const pile = piles[piles.length - 1];
    // The file around the pictures adds about a kilobyte a page.
    if (!pile || weight + page.photo.size + 1024 * (pile.length + 1) > MOST_BYTES) {
      piles.push([page]);
      weight = page.photo.size;
    } else {
      pile.push(page);
      weight += page.photo.size;
    }
  }
  return Promise.all(piles.map(async (pile) => {
    const buffers = await Promise.all(pile.map((p) => p.photo.arrayBuffer()));
    return { at: pile.map((p) => p.at), file: await knife.file({ op: "bind", photos: buffers }, buffers) };
  }));
}

/** Cuts only the chosen pages out of the file, in slices Document AI will take. */
export async function cutPages(file: File, book: OpenBook, pages: Page[], signal: AbortSignal): Promise<Slice[]> {
  const knife = new Knife(signal);
  const asPhotos = async (some: Page[]) => {
    const photos: { at: number; photo: Blob }[] = [];
    for (const page of some) {
      signal.throwIfAborted();
      photos.push({ at: page.at, photo: await book.photo(page.number, PHOTO_SIDE) });
    }
    return bind(knife, photos);
  };
  const cut = async (some: Page[]): Promise<Slice[]> => {
    signal.throwIfAborted();
    const part = await knife.file({ op: "cut", pages: some.map((p) => p.number) });
    if (part.size <= MOST_BYTES) return [{ at: some.map((p) => p.at), file: part }];
    if (some.length === 1 || part.size / some.length > HEAVY_PAGE) return asPhotos(some);
    const half = Math.ceil(some.length / 2);
    return [...(await cut(some.slice(0, half))), ...(await cut(some.slice(half)))];
  };
  try {
    const whole = await file.arrayBuffer();
    const loaded = await knife.ask({ op: "load", file: whole }, [whole]).then(() => true, () => false);
    if (knife.isClosed) throw new Error("The cutting stopped");
    const slices: Slice[] = [];
    for (const some of shareOut(pages)) {
      // Some slightly damaged files can be drawn but not cut. A photo of the page reads as well.
      slices.push(...(loaded
        ? await cut(some).catch((error) => {
          if (knife.isClosed || signal.aborted) throw error;
          return asPhotos(some);
        })
        : await asPhotos(some)));
    }
    return slices;
  } finally {
    knife.close();
  }
}

/** Photos of pages, bound into files Document AI will take. */
export async function bindPhotos(photos: Blob[], pages: Page[], signal: AbortSignal): Promise<Slice[]> {
  const knife = new Knife(signal);
  try {
    const piles = shareOut(pages.map((p) => ({ at: p.at, photo: photos[p.number - 1] })));
    return (await Promise.all(piles.map((pile) => bind(knife, pile)))).flat();
  } finally {
    knife.close();
  }
}
