import type { BookGraph, BookPage, Lang, ProductTrace } from "@/lib/types";
import { checkPageWords, isPageNumberLine, joinPages, PAGE_CHECK_NOTICE, type PageEvidence } from "@/lib/flow";
import { api, ApiError } from "./api";
import { coverLines, MAX_CHARS, MAX_PAGES, numberedAsInFile, pagesFromText } from "./chapter";
import { shrinkPhotoFace } from "./faceImage";
import { Pace, PARTS_AT_ONCE } from "./pace";
import { plain } from "./pageLayout";
import type { Page, Slice } from "./pdf/cut";
import { guessLanguage, isJunkAuthor, isJunkTitle, titleAndAuthorFromPage, titleFromFile, titleFromText } from "./pdf/guess";
import type { OpenBook } from "./pdf/open";
import {
  dropDraft,
  dropDraftPart,
  keepBook,
  keepDraft,
  keepDraftParts,
  keepPageFace,
  keepPageFaces,
  readBook,
  readDraft,
  readDraftParts,
} from "./storage";

const EMPTY_BLOB = new Blob();

const FEWEST_CHARS = 400;
/** A document this short goes in one request, so there is nothing to choose. */
export const SHORT_PAGES = 20;
const STILL_MS = 6 * 60_000;
const PHOTO_SIDE = 2_000;
const MOST_PHOTO_BYTES = 3.9 * 1024 * 1024;
/** Ignore sparse watermarks or blank covers when checking text-layer coverage. */
const MIN_CHECK_WORDS = 8;

export interface Range { from: number; to: number }
export interface Photo { id: string; name: string; blob: Blob; url: string }

export type Source =
  | { kind: "pdf"; file: File; book: OpenBook; range: Range | null; next: "from" | "to"; entry: string | null }
  | { kind: "photo"; photos: Photo[] }
  | { kind: "text"; text: string };

export interface Part {
  id: string;
  at: number[];
  file: Blob;
  state: "waiting" | "sending" | "reading" | "read" | "failed";
  jobId: string | null;
  done: number;
  why: string | null;
}

/** What went wrong, and the one thing that would help. */
export interface Trouble { heading: string; words: string; fix: "map" | "pages" | "fit" | "keep" | "choose" }

/** What a page said, and how it was laid out when Document AI could tell. */
export type ReadPage = Pick<BookPage, "text" | "blocks">;

export interface Work {
  title: string;
  language: Lang;
  sourceType: "pdf" | "photo" | "text";
  note: string | null;
  /** The number each page has in the reader's own file. */
  numbers: number[];
  /** Pages read so far, by their place in the chapter. */
  read: Record<number, ReadPage>;
  parts: Part[];
  phase: "cutting" | "reading" | "mapping" | "trouble" | "ready";
  mapping: number | null;
  /** Times measured in this browser, for the reader who wants to check. */
  readMs: number;
  mapMs: number;
  trace: ProductTrace[];
  trouble: Trouble | null;
  book: BookGraph | null;
  cover: number[][];
  /** Layout evidence read from a PDF's text layer, indexed by chapter page (1..N). */
  evidence?: PageEvidence[];
  /** Chapter pages already retried once by themselves after a low word-match check. */
  rechecked?: Record<number, boolean>;
  /** Chapter pages that stayed below 97% text-layer match after retry. */
  uncertain?: number[];
  /** Author read from page 1 or PDF metadata, when present. */
  author?: string;
  /** True when the starting title fell back to a junk file name or metadata. */
  titleFromJunk?: boolean;
}

interface FaceRun {
  book: OpenBook | null;
  stopper: AbortController;
  bookId: string | null;
  finished: boolean;
}

export interface AddState {
  stage: "empty" | "opening" | "choosing" | "working";
  opening: string;
  source: Source | null;
  title: string;
  language: Lang;
  /** False when nothing in the pages told us the language, so the reader should look. */
  languageKnown: boolean;
  problem: string | null;
  work: Work | null;
}

export const EMPTY: AddState = {
  stage: "empty", opening: "", source: null, title: "", language: "en-IN", languageKnown: true, problem: null, work: null,
};

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(new ApiError("CANCELLED", 0, ""));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    if (signal.aborted) stop();
    else signal.addEventListener("abort", stop, { once: true });
  });

export const pageRange = (from: number, to: number) => (from === to ? `page ${from}` : `pages ${from} to ${to}`);

const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
const isPhoto = (f: File) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif|tiff?)$/i.test(f.name);
const isHeic = (f: File) => /image\/hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);
const isText = (f: File) => f.type.startsWith("text/") || /\.(txt|md)$/i.test(f.name);

const PHOTO_QUALITIES = [0.82, 0.7, 0.58, 0.45] as const;
const PHOTO_SCALES = [1, 0.8, 0.65, 0.5] as const;

export function unreadPhotoMessage(unread: File[]): string {
  const names = unread.map((f) => `“${f.name}”`).join(", ");
  const one = unread.length === 1;
  const heic = unread.filter(isHeic);
  if (heic.length === unread.length) {
    return `This browser cannot decode ${one ? "the HEIC photo" : "the HEIC photos"} ${names}, so save ${one ? "it" : "them"} as JPEG and add ${one ? "it" : "them"} again.`;
  }
  if (heic.length > 0) {
    const heicNames = heic.map((f) => `“${f.name}”`).join(", ");
    return `This browser cannot open ${names}, so save ${one ? "it" : "them"} as JPEG (including ${heic.length === 1 ? "the HEIC photo" : "the HEIC photos"} ${heicNames}) and add ${one ? "it" : "them"} again.`;
  }
  return `This browser cannot open ${names}. Save ${one ? "it" : "them"} as JPEG and add ${one ? "it" : "them"} again.`;
}

/** Failures that would meet every other part too, so asking again only wastes the reader's time. */
const HOPELESS = /^(NO_KEY|BAD_KEY|AUTH_ERROR|OUT_OF_CREDIT|SEAT_BUDGET_EXHAUSTED|RATE_LIMIT(ED)?|CANCELLED)$/;

/** Why Sarvam did not do its part, in words the reader can act on. */
function why(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong on this page.";
  const { code, status, message } = error;
  if (code === "NO_KEY") return "This copy of Limn has no Sarvam key, so it cannot read new chapters. The chapters on the shelf work without one.";
  if (code === "BAD_KEY" || code === "AUTH_ERROR") return "Sarvam did not accept this copy's key. Whoever runs this copy needs to check it.";
  if (code === "OUT_OF_CREDIT" || status === 402 || code === "SEAT_BUDGET_EXHAUSTED") return "The Sarvam credit for this copy has run out. The chapters on the shelf still work.";
  if (status === 429) return "Too many chapters were sent in a short time. Wait a few minutes, then go on from here.";
  if (code === "INVALID_MODEL_OUTPUT") return "Sarvam sent back something Limn could not use.";
  if (code === "UNGROUNDED_GRAPH") return "Too few points could be matched to an exact line in your pages, and Limn does not keep a point it cannot show you. Short extracts, tables and blurred scans cause this most.";
  if (code === "FILE_TOO_LARGE" || code === "PAYLOAD_TOO_LARGE" || status === 413) return "It was too large to send. Choose fewer pages.";
  if (code === "TIMEOUT" || status === 504) return "Sarvam took too long to answer.";
  if (code === "OFFLINE") return "The connection dropped.";
  if (code === "NETWORK_ERROR") return "Limn could not reach Sarvam.";
  if (code === "INGEST" && message) return message;
  return "Sarvam could not finish this.";
}

function openProblem(name: string, reason: string): string {
  if (reason === "locked") return `“${name}” is locked with a password. Save a copy without the password and drop that here, or paste the chapter’s text.`;
  if (reason === "sealed") return `“${name}” opens, but it is locked against copying pages, so Limn will not cut a chapter out of it. Add photos of the pages, or paste the text.`;
  return `“${name}” is damaged and could not be opened. Download it again, or add photos of the pages, or paste the text.`;
}

/**
 * Everything about adding a chapter. It lives outside the page's components, so the reader can open another
 * chapter while this one is read and find it where they left it.
 */
class AddDesk {
  private state = EMPTY;
  private listeners = new Set<() => void>();
  private stopper = new AbortController();
  private draftId: string | null = null;
  /** Shared by every part, because the server counts them together. */
  private pace = new Pace();
  private typed = { title: false, language: false };
  /** Pages already read from the open source, by their number in it, so no page is sent twice. */
  private known = { language: "" as Lang | "", texts: new Map<number, ReadPage>() };
  private savedFaces = new Map<number, Blob>();
  private pageFaces = new Map<number, Blob>();
  private faceRun: FaceRun | null = null;
  /** Open PDFs still finishing background page-face saves after the book is already shelved. */
  private detachedBooks = new Set<OpenBook>();
  private sourceAuthor = "";
  private autoTitleJunk = false;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getState = () => this.state;
  getServerState = () => EMPTY;

  private set(patch: Partial<AddState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((tell) => tell());
  }

  private setWork(patch: Partial<Work>) {
    if (this.state.work) this.set({ work: { ...this.state.work, ...patch } });
  }

  private setPart(id: string, patch: Partial<Part>) {
    const { work } = this.state;
    if (work) this.setWork({ parts: work.parts.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  }

  // ---- Opening

  /** Takes whatever was dropped, chosen or pasted, and works out what it is. */
  async open(files: File[]) {
    if (files.length === 0 || this.state.stage === "working" || this.state.stage === "opening") return;
    const pdf = files.find(isPdf);
    if (pdf) return this.openPdf(pdf);
    const photos = files.filter(isPhoto);
    if (photos.length > 0) return this.openPhotos(photos);
    if (isText(files[0])) {
      this.openText(await files[0].text());
      const fileTitle = titleFromFile(files[0].name);
      if (!this.typed.title && fileTitle && (!this.state.title || !isJunkTitle(files[0].name))) {
        this.set({ title: fileTitle });
      }
      return;
    }
    this.set({ problem: `Limn cannot open “${files[0].name}”. It takes PDFs, photos of pages and plain text. From another kind of file, save a PDF or paste the text.` });
  }

  private async openPdf(file: File) {
    const before = this.state;
    this.set({ stage: "opening", opening: file.name, problem: null });
    try {
      const { openPdf } = await import("./pdf/open");
      const book = await openPdf(file);
      this.clearSource();
      this.sourceAuthor = book.author ?? "";
      this.autoTitleJunk = Boolean(book.titleFromJunk);
      const whole = book.pages <= MAX_PAGES && (book.pages <= SHORT_PAGES || book.contents.length === 0);
      this.set({
        stage: "choosing", title: book.title, language: book.language ?? "en-IN", languageKnown: book.language !== null,
        source: { kind: "pdf", file, book, range: whole ? { from: 1, to: book.pages } : null, next: "from", entry: null },
      });
    } catch (error) {
      const reason = error instanceof Error && error.name !== "ChunkLoadError" ? ("reason" in error ? String(error.reason) : "broken") : "broken";
      this.set({ ...before, stage: before.source ? "choosing" : "empty", problem: openProblem(file.name, reason) });
    }
  }

  private async openPhotos(files: File[]) {
    const before = this.state;
    const kept = before.source?.kind === "photo" ? before.source.photos : [];
    this.set({ stage: "opening", opening: files.length === 1 ? files[0].name : `${files.length} photos`, problem: null });
    const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const photos: Photo[] = [];
    const unread: File[] = [];
    let trimmed = false;
    for (const file of sorted) {
      if (kept.length + photos.length >= MAX_PAGES) {
        trimmed = true;
        break;
      }
      const blob = await shrinkPhoto(file);
      if (blob) photos.push({ id: crypto.randomUUID(), name: file.name, blob, url: URL.createObjectURL(blob) });
      else unread.push(file);
    }
    const all = [...kept, ...photos];
    const problem = unread.length > 0
      ? unreadPhotoMessage(unread)
      : trimmed ? `Limn takes ${MAX_PAGES} pages at a time, so the first ${MAX_PAGES} photos were kept.` : null;
    if (all.length === 0) return this.set({ ...before, stage: before.source ? "choosing" : "empty", problem });
    if (kept.length === 0) {
      this.clearSource();
      this.set({ title: "", language: "en-IN", languageKnown: false });
    }
    this.set({ stage: "choosing", source: { kind: "photo", photos: all.slice(0, MAX_PAGES) }, problem });
  }

  openText(text: string) {
    this.clearSource();
    this.set({ stage: "choosing", source: { kind: "text", text }, title: "", problem: null });
    this.setText(text);
  }

  /** Puts the source away and starts again with an empty desk. */
  clear = () => {
    this.stop();
    this.clearSource();
    this.set(EMPTY);
  };

  private clearSource() {
    this.stopFaceCapture();
    const { source } = this.state;
    if (source?.kind === "pdf" && !this.detachedBooks.has(source.book)) source.book.close();
    if (source?.kind === "photo") source.photos.forEach((p) => URL.revokeObjectURL(p.url));
    this.known = { language: "", texts: new Map() };
    this.typed = { title: false, language: false };
    this.sourceAuthor = "";
    this.autoTitleJunk = false;
    this.savedFaces.clear();
  }

  private stopFaceCapture() {
    if (this.faceRun && !this.faceRun.bookId) {
      this.faceRun.stopper.abort();
    }
    this.faceRun = null;
    this.pageFaces.clear();
  }

  // ---- Choosing

  setTitle(title: string) {
    this.typed.title = true;
    this.autoTitleJunk = false;
    this.set({ title, problem: null });
  }

  setLanguage(language: Lang) {
    this.typed.language = true;
    this.set({ language, languageKnown: true });
  }

  setText(text: string) {
    const guess = guessLanguage(text);
    this.set({
      source: { kind: "text", text }, problem: null, languageKnown: true,
      ...(this.typed.title ? {} : { title: titleFromText(text) }),
      ...(this.typed.language || !guess ? {} : { language: guess }),
    });
  }

  /** Chooses a chapter from the contents page, or any run of pages. */
  choose(range: Range, from: { entry: string; title: string } | null = null) {
    const { source } = this.state;
    if (source?.kind !== "pdf") return;
    const first = Math.min(Math.max(1, range.from), source.book.pages);
    const last = Math.min(Math.max(first, range.to), source.book.pages, first + MAX_PAGES - 1);
    if (from && !this.typed.title) this.autoTitleJunk = false;
    this.set({
      source: { ...source, range: { from: first, to: last }, next: "from", entry: from?.entry ?? null },
      problem: null,
      ...(from && !this.typed.title ? { title: from.title } : {}),
    });
  }

  /** The strip works in two taps: the first page, then the last. */
  tap(page: number) {
    const { source } = this.state;
    if (source?.kind !== "pdf") return;
    if (source.next === "to" && source.range && page >= source.range.from) return this.choose({ from: source.range.from, to: page });
    this.set({ source: { ...source, range: { from: page, to: page }, next: "to", entry: null }, problem: null });
  }

  setPhotos(photos: Photo[]) {
    const { source } = this.state;
    if (source?.kind !== "photo") return;
    source.photos.filter((p) => !photos.includes(p)).forEach((p) => URL.revokeObjectURL(p.url));
    if (photos.length === 0) return this.clear();
    // A page's number is its place in the row, so what was read under the old order no longer fits.
    this.known.texts.clear();
    this.set({ source: { kind: "photo", photos }, problem: null });
  }

  /** The picture of a page in the chapter being read, by its number in the source. */
  async face(number: number): Promise<Blob | null> {
    const { source } = this.state;
    const saved = this.savedFaces.get(number);
    if (saved) return saved;
    if (source?.kind === "photo") return source.photos[number - 1]?.blob ?? null;
    if (source?.kind === "pdf") return source.book.face(number).catch(() => null);
    return null;
  }

  // ---- Reading

  private wrong(): string | null {
    const { source, title } = this.state;
    if (source?.kind === "pdf" && !source.range) return "Choose the pages of your chapter first.";
    if (source?.kind === "text" && source.text.trim().length < FEWEST_CHARS) return "Paste a few paragraphs at least, so there is something to ask about.";
    if (source?.kind === "text" && source.text.length > MAX_CHARS) return `That is ${source.text.length.toLocaleString("en-IN")} characters. Limn takes up to ${MAX_CHARS.toLocaleString("en-IN")} at once, so paste one chapter.`;
    // Photos carry no name, so a chapter of photos is named from its first page once that has been read.
    return title.trim() || source?.kind === "photo" ? null : "Give the chapter a title, so you can find it on your shelf.";
  }

  start = () => {
    const { source, title, language } = this.state;
    const problem = this.wrong();
    if (problem || !source) return this.set({ problem });
    if (this.known.language !== language) this.known = { language, texts: new Map() };
    const numbers = source.kind === "pdf" && source.range
      ? Array.from({ length: source.range.to - source.range.from + 1 }, (_, i) => (source.range?.from ?? 1) + i)
      : source.kind === "photo" ? source.photos.map((_, i) => i + 1) : [];
    const read: Record<number, ReadPage> = {};
    if (source.kind === "text") {
      for (const { page, ...rest } of pagesFromText(source.text.trim())) {
        read[page] = rest;
        numbers.push(page);
      }
    } else {
      numbers.forEach((n, i) => {
        const known = this.known.texts.get(n);
        if (known) read[i + 1] = known;
      });
    }
    let note: string | null = null;
    if (source.kind === "pdf" && numbers.length < source.book.pages) {
      note = `${pageRange(numbers[0], numbers[numbers.length - 1]).replace("p", "P")} of “${source.book.title}”.`;
    }
    this.draftId = crypto.randomUUID();
    this.set({
      stage: "working", problem: null,
      work: {
        title: title.trim(),
        language,
        sourceType: source.kind,
        note,
        numbers,
        read,
        parts: [],
        phase: "cutting",
        mapping: null,
        readMs: 0,
        mapMs: 0,
        trace: [],
        trouble: null,
        book: null,
        cover: [],
        ...(this.sourceAuthor ? { author: this.sourceAuthor } : {}),
        ...(this.autoTitleJunk ? { titleFromJunk: true } : {}),
      },
    });
    this.run(async (signal) => {
      const missing: Page[] = numbers.map((number, i) => ({ at: i + 1, number })).filter((p) => !read[p.at]);
      const evidenceTask =
        source.kind === "pdf" && source.book.evidence
          ? source.book.evidence(numbers).catch((): PageEvidence[] => [])
          : Promise.resolve<PageEvidence[]>([]);
      if (source.kind === "pdf" || source.kind === "photo") {
        this.startFaceCapture(source, numbers);
      }
      const [slices, rawEvidence] = await Promise.all([
        missing.length > 0 ? this.cut(source, missing, signal) : Promise.resolve<Slice[]>([]),
        evidenceTask,
      ]);
      if (signal.aborted) return;
      if (rawEvidence.length > 0) {
        const atByNumber = new Map(numbers.map((num, idx) => [num, idx + 1]));
        const evidence = rawEvidence
          .map((ev) => ({ ...ev, page: atByNumber.get(ev.page) ?? ev.page }))
          .sort((a, b) => a.page - b.page);
        this.setWork({ evidence });
      }
      if (missing.length > 0) {
        const parts: Part[] = slices.map(({ at, file }) => ({ id: crypto.randomUUID(), at, file, state: "waiting", jobId: null, done: 0, why: null }));
        this.setWork({ parts });
        if (this.draftId) void keepDraftParts(this.draftId, parts);
        void this.saveFaces(signal);
      }
      await this.read(signal);
    });
  };

  private startFaceCapture(source: Extract<Source, { kind: "pdf" | "photo" }>, numbers: number[]) {
    this.stopFaceCapture();
    const run: FaceRun = {
      book: source.kind === "pdf" ? source.book : null,
      stopper: new AbortController(),
      bookId: null,
      finished: false,
    };
    this.faceRun = run;
    const photos = source.kind === "photo" ? source.photos.map((p) => p.blob) : [];

    void (async () => {
      try {
        for (const n of numbers) {
          if (run.stopper.signal.aborted) break;
          let blob: Blob | null = null;
          if (source.kind === "pdf") {
            blob = source.book.picture ? await source.book.picture(n).catch(() => null) : null;
          } else {
            const photo = photos[n - 1];
            blob = photo ? await shrinkPhotoFace(photo) : null;
          }
          if (run.stopper.signal.aborted || !blob) continue;
          if (run.bookId) {
            if (!readBook(run.bookId)) break;
            const ok = await keepPageFace(run.bookId, n, blob);
            if (!ok) break;
          } else {
            this.pageFaces.set(n, blob);
          }
        }
      } finally {
        run.finished = true;
        if (run.book && this.detachedBooks.has(run.book)) {
          this.detachedBooks.delete(run.book);
          run.book.close();
        }
      }
    })();
  }

  private async cut(source: Source, pages: Page[], signal: AbortSignal): Promise<Slice[]> {
    try {
      const { cutPages, bindPhotos } = await import("./pdf/cut");
      if (source.kind === "pdf") return await cutPages(source.file, source.book, pages, signal);
      if (source.kind === "photo") return await bindPhotos(source.photos.map((p) => p.blob), pages, signal);
      return [];
    } catch (error) {
      if (signal.aborted) throw error;
      throw new CutError();
    }
  }

  /** Runs one stretch of work, and turns whatever goes wrong into something the reader can act on. */
  private run(work: (signal: AbortSignal) => Promise<void>) {
    this.stopper.abort();
    const stopper = (this.stopper = new AbortController());
    work(stopper.signal).catch((error: unknown) => {
      if (stopper.signal.aborted || (error instanceof ApiError && error.code === "CANCELLED")) return;
      if (error instanceof CutError) {
        this.trouble({ heading: "These pages could not be taken out of the file", words: "Nothing was sent. The file may be damaged there. Choose other pages, add photos of these, or paste their text.", fix: "choose" });
      } else {
        const mapping = this.state.work?.phase === "mapping";
        this.trouble(mapping ? mapTrouble(error) : { heading: "The reading stopped", words: `${why(error)} The pages already read are kept.`, fix: "pages" });
      }
    });
  }

  private trouble(trouble: Trouble) {
    this.setWork({ phase: "trouble", trouble });
    void this.save();
  }

  private async read(signal: AbortSignal) {
    this.setWork({ phase: "reading", trouble: null });
    void this.save();
    const queue = (this.state.work?.parts ?? []).filter((p) => p.state !== "read" && p.state !== "failed").map((p) => p.id);
    let stopped: unknown = null;
    const began = Date.now();
    const readBefore = this.state.work?.readMs ?? 0;
    const sent = queue.length > 0;
    await Promise.all(Array.from({ length: PARTS_AT_ONCE }, async () => {
      for (let id = queue.shift(); id && !stopped; id = queue.shift()) {
        try {
          await this.readPart(id, signal);
        } catch (error) {
          stopped ??= error;
        }
      }
    }));
    if (sent) this.setWork({ readMs: readBefore + Date.now() - began });
    if (stopped) {
      // The parts that were under way are asked for again when the reader goes on.
      throw stopped;
    }
    const failed = this.state.work?.parts.filter((p) => p.state === "failed") ?? [];
    if (failed.length > 0) return this.trouble(this.missing(failed));
    await this.verifyPages(signal);
    await this.map(signal);
  }

  /** Checks pages with a text layer against our read; retries once on its own if below 97%. */
  private async verifyPages(signal: AbortSignal) {
    const { work, source } = this.state;
    const evidence = work?.evidence;
    if (!work || !evidence || evidence.length === 0) return;

    const read = { ...work.read };
    const rechecked: Record<number, boolean> = { ...(work.rechecked ?? {}) };
    const uncertain = new Set<number>(work.uncertain ?? []);
    let changed = false;

    for (const ev of evidence) {
      if (signal.aborted) return;
      if (ev.words.length < MIN_CHECK_WORDS) continue;
      const current = read[ev.page];
      const firstCheck = checkPageWords(ev.words, current?.text ?? "");
      if (!firstCheck.below) {
        if (uncertain.delete(ev.page)) changed = true;
        continue;
      }

      if (!rechecked[ev.page] && source?.kind === "pdf") {
        const fileNumber = work.numbers[ev.page - 1];
        if (fileNumber !== undefined) {
          rechecked[ev.page] = true;
          changed = true;
          let bestCheck = firstCheck;
          try {
            const slices = await this.cut(source, [{ at: ev.page, number: fileNumber }], signal);
            const single = slices[0];
            if (single) {
              const retried = await this.readSinglePage(single.file, work.language, signal);
              if (retried) {
                const retryCheck = checkPageWords(ev.words, retried.text);
                if (retryCheck.ratio > bestCheck.ratio) {
                  read[ev.page] = retried;
                  this.known.texts.set(fileNumber, retried);
                  bestCheck = retryCheck;
                }
              }
            }
          } catch (error) {
            if (signal.aborted || (error instanceof ApiError && error.code === "CANCELLED")) throw error;
          }
          if (bestCheck.below) uncertain.add(ev.page);
          else uncertain.delete(ev.page);
          continue;
        }
      }

      if (!uncertain.has(ev.page)) {
        uncertain.add(ev.page);
        changed = true;
      }
    }

    if (changed) {
      this.setWork({ read, rechecked, uncertain: [...uncertain].sort((a, b) => a - b) });
      void this.save();
    }
  }

  private async readSinglePage(blob: Blob, language: Lang, signal: AbortSignal): Promise<ReadPage | null> {
    const file = new File([blob], "page.pdf", { type: blob.type || "application/pdf" });
    const { jobId } = await api.ingestStart(file, language, () => {}, signal);
    let moved = Date.now();
    let lost = 0;
    while (Date.now() - moved < STILL_MS) {
      await wait(this.pace.next(Date.now()), signal);
      try {
        const status = await api.ingestStatus(jobId, signal);
        lost = 0;
        if (status.status === "done") {
          const page = status.pages[0];
          return page ? { text: page.text, ...(page.blocks ? { blocks: page.blocks } : {}) } : null;
        }
        if (status.status === "failed") return null;
        if (status.pagesDone > 0) moved = Date.now();
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        if (signal.aborted || HOPELESS.test(error.code)) throw error;
        const busy = error.status === 429;
        const passing = busy || error.status >= 500 || error.code === "OFFLINE" || error.code === "TIMEOUT";
        if (!passing || (lost += 1) > 3) return null;
        await wait(busy ? 20_000 : 3_000 * lost, signal);
      }
    }
    return null;
  }

  private missing(failed: Part[]): Trouble {
    const numbers = this.state.work?.numbers ?? [];
    const named = failed.map((p) => pageRange(numbers[p.at[0] - 1], numbers[p.at[p.at.length - 1] - 1])).join(", and ");
    const read = Object.keys(this.state.work?.read ?? {}).length;
    return {
      heading: `${named.replace("p", "P")} could not be read`,
      words: `${failed[0].why ?? ""} Limn tried twice.${read > 0 ? ` The other ${read === 1 ? "page is" : `${read} pages are`} read and kept.` : ""}`,
      fix: "pages",
    };
  }

  private async readPart(id: string, signal: AbortSignal) {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await this.askForPart(id, signal, attempt > 0);
      } catch (error) {
        if (signal.aborted || (error instanceof ApiError && HOPELESS.test(error.code))) {
          if (!signal.aborted) this.setPart(id, { state: "waiting" });
          throw error;
        }
        this.setPart(id, { jobId: null, done: 0, state: "waiting" });
        if (attempt > 0) return this.setPart(id, { state: "failed", why: why(error) });
        await wait(1_500, signal);
      }
    }
  }

  /** last: there is no further try, so pages that failed are left out and named. */
  private async askForPart(id: string, signal: AbortSignal, last: boolean) {
    const part = this.state.work?.parts.find((p) => p.id === id);
    const language = this.state.work?.language ?? "en-IN";
    if (!part) return;
    let { jobId } = part;
    if (!jobId) {
      this.setPart(id, { state: "sending" });
      const file = new File([part.file], "pages.pdf", { type: part.file.type });
      ({ jobId } = await api.ingestStart(file, language, () => {}, signal));
    }
    this.setPart(id, { state: "reading", jobId });
    void this.save();
    let moved = Date.now();
    let done = 0;
    let lost = 0;
    while (Date.now() - moved < STILL_MS) {
      await wait(this.pace.next(Date.now()), signal);
      try {
        const status = await api.ingestStatus(jobId, signal);
        lost = 0;
        if (status.status === "done") {
          if (status.failed && !last) throw new ApiError("INGEST", 422, "Some pages could not be read.");
          return this.keepPages(id, status.pages, status.failed ?? []);
        }
        if (status.status === "failed") throw new ApiError("INGEST", 422, status.message);
        if (status.pagesDone > done) {
          done = Math.min(status.pagesDone, part.at.length);
          moved = Date.now();
          this.setPart(id, { done });
        }
      } catch (error) {
        // The job runs on at Sarvam whatever happens to one question about it, so a few lost answers are fine.
        if (!(error instanceof ApiError)) throw error;
        const busy = error.status === 429;
        const passing = busy || (!HOPELESS.test(error.code) && (error.status >= 500 || error.code === "OFFLINE" || error.code === "TIMEOUT"));
        if (!passing || (lost += 1) > 5) throw error;
        await wait(busy ? 20_000 : 3_000 * lost, signal);
      }
    }
    throw new ApiError("TIMEOUT", 0, "");
  }

  private keepPages(id: string, pages: BookPage[], failed: number[]) {
    const { work } = this.state;
    const part = work?.parts.find((p) => p.id === id);
    if (!work || !part) return;
    const read = { ...work.read };
    part.at.forEach((at, i) => {
      // Document AI leaves out pages with no words on them, and numbers the rest by their place in the file.
      const page = pages.find((p) => p.page === i + 1);
      read[at] = { text: page?.text ?? "", ...(page?.blocks ? { blocks: page.blocks } : {}) };
      this.known.texts.set(work.numbers[at - 1], read[at]);
    });
    const lost = failed.flatMap((n) => work.numbers[part.at[n - 1] - 1] ?? []);
    const left = lost.length > 0 ? `Limn could not read page ${lost.join(", ")}, so ${lost.length === 1 ? "it is" : "they are"} left out.` : null;
    this.setWork({ read, ...(left ? { note: [work.note, left].filter(Boolean).join(" ").slice(0, 500) } : {}) });
    this.setPart(id, { state: "read", done: part.at.length, file: EMPTY_BLOB });
    if (this.draftId) void dropDraftPart(this.draftId, id);
    void this.save();
  }

  // ---- Mapping

  private pages(): BookPage[] {
    return Object.entries(this.state.work?.read ?? {})
      .map(([page, rest]) => ({ page: Number(page), ...rest }))
      .filter((p) => p.text.trim() !== "")
      .sort((a, b) => a.page - b.page);
  }

  private async map(signal: AbortSignal, most = Infinity) {
    const { work } = this.state;
    if (!work) return;
    const uncertain = new Set(work.uncertain ?? []);
    const rawPages = this.pages()
      .filter((p) => p.page <= most)
      .map((p) => (uncertain.has(p.page) ? { ...p, warning: PAGE_CHECK_NOTICE } : p));
    // Pages come back from several Document AI jobs, so rejoin broken paragraphs once all are here.
    const pages = joinPages(rawPages, work.evidence);
    const size = pages.reduce((sum, p) => sum + p.text.length, 0);
    if (size < FEWEST_CHARS) {
      return this.trouble({ heading: "There is not enough text here", words: "Limn found almost no words on these pages. If they are photos or scans, a sharper, flatter picture helps. Otherwise choose other pages.", fix: "choose" });
    }
    if (size > MAX_CHARS) {
      return this.trouble({
        heading: "This is too long for one chapter",
        words: `These pages hold ${size.toLocaleString("en-IN")} characters, and one chapter can hold ${MAX_CHARS.toLocaleString("en-IN")}. Up to page ${work.numbers[this.fits() - 1]} fits. You can add the rest as a second chapter.`,
        fix: "fit",
      });
    }
    const pageMeta = titleAndAuthorFromPage(pages[0]);
    const needsPageTitle =
      !this.typed.title && (!work.title || Boolean(work.titleFromJunk) || isJunkTitle(work.title));
    const title =
      (needsPageTitle && pageMeta.title) || work.title || pageMeta.title || fallbackTitle(pages) || "Your pages";
    const began = Date.now();
    this.setWork({ title, phase: "mapping", mapping: began, trouble: null, cover: coverLines(pages) });
    const { book, trace } = await api.compile({ title, pages, language: work.language, sourceType: work.sourceType }, signal);
    const hasSubtitle = Boolean(book.chapter.trim()) && plain(book.chapter) !== plain(title);
    const lastNumber = work.numbers[Math.min(work.numbers.length, most) - 1] ?? work.numbers[work.numbers.length - 1];
    const chapter =
      hasSubtitle
        ? book.chapter
        : (work.sourceType === "pdf" || work.sourceType === "photo") && work.numbers.length > 0 && lastNumber !== undefined
          ? pageRange(work.numbers[0], lastNumber).replace(/^p/, "P")
          : title;
    const modelAuthor = book.author && !isJunkAuthor(book.author) ? book.author : "";
    const savedAuthor = work.author && !isJunkAuthor(work.author) ? work.author : "";
    const author = pageMeta.author || savedAuthor || this.sourceAuthor || modelAuthor || undefined;
    // The pages are kept as joined here, layout and all.
    const kept: BookGraph = {
      ...book,
      title,
      chapter,
      pages,
      ...(work.note ? { sourceNote: work.note } : {}),
    };
    // A part that opens with the author's name is named after its first idea instead.
    if (author) {
      kept.topics = kept.topics?.map((t) => (plain(t.title) === plain(author) ? { ...t, title: kept.nodes.find((n) => n.id === t.nodeIds[0])?.title ?? t.title } : t));
      kept.author = author;
    } else delete kept.author;
    this.setWork({ mapMs: Date.now() - began, trace, book: numberedAsInFile(kept, work.numbers) });
    this.shelve();
  }

  /** The last page that still fits in one map. */
  private fits(): number {
    let size = 0;
    let last = 1;
    for (const { page, text } of this.pages()) {
      size += text.length;
      if (size > MAX_CHARS) break;
      last = page;
    }
    return last;
  }

  private shelve() {
    const { work } = this.state;
    if (!work?.book) return;
    const kept = keepBook(work.book, work.cover);
    if (!kept) {
      return this.trouble({ heading: "Your book is ready, but there is no room to keep them", words: "This browser’s storage is full. Remove a chapter from your shelf below, then keep this one. It is safe until you do.", fix: "keep" });
    }
    const readyFaces = [...this.pageFaces.entries()];
    if (this.faceRun && !this.faceRun.stopper.signal.aborted) {
      this.faceRun.bookId = kept.id;
      if (this.faceRun.book && !this.faceRun.finished) {
        this.detachedBooks.add(this.faceRun.book);
      }
    }
    this.pageFaces.clear();
    if (readyFaces.length > 0) void keepPageFaces(kept.id, readyFaces);
    this.setWork({ phase: "ready", book: kept });
    this.forget();
  }

  // ---- What the reader can do about it

  /** Reads the missing pages again, and only those. */
  readAgain = () => {
    const { work } = this.state;
    if (!work) return;
    if (work.parts.length === 0) return this.start();
    this.setWork({ parts: work.parts.map((p) => (p.state === "read" ? p : { ...p, state: "waiting", why: null })) });
    this.run((signal) => this.read(signal));
  };

  /** Draws the map from the pages that are here. Nothing is read twice. */
  drawAgain = () => this.run((signal) => this.map(signal));
  drawWhatFits = () => this.run((signal) => this.map(signal, this.fits()));
  keepAgain = () => this.shelve();

  /** Stops, and puts the chooser back as it was. Pages already read stay known. */
  stop = () => {
    this.stopper.abort();
    this.stopFaceCapture();
    this.forget();
    if (this.state.stage === "working") this.set({ stage: this.state.source ? "choosing" : "empty", work: null, problem: null });
  };

  /** The finished book is on the shelf, so the desk is free for the next one. */
  finish = () => {
    this.clearSource();
    this.set(EMPTY);
  };

  // ---- Surviving a reload

  private async save() {
    const { work } = this.state;
    if (!work || !this.draftId) return;
    // Part blobs are kept under their own keys once, so progress saves stay small.
    const light: Work = {
      ...work,
      parts: work.parts.map((part) => (part.file.size === 0 ? part : { ...part, file: EMPTY_BLOB })),
    };
    await keepDraft(this.draftId, light);
  }

  private async saveFaces(signal: AbortSignal) {
    const { work } = this.state;
    const draftId = this.draftId;
    if (!work || !draftId) return;
    const id = `${draftId}:faces`;
    for (const n of work.numbers) {
      if (signal.aborted) return;
      const face = await this.face(n);
      if (face) this.savedFaces.set(n, face);
    }
    if (!signal.aborted && this.draftId === draftId) await keepDraft(id, [...this.savedFaces], false);
  }

  private forget() {
    if (this.draftId) void dropDraft(this.draftId);
    this.draftId = null;
  }

  /** Picks up a chapter this tab was reading before the page was reloaded. */
  async resume() {
    if (this.state.stage !== "empty" || this.draftId) return;
    const draft = await readDraft<Work, [number, Blob][]>();
    if (!draft || this.state.stage !== "empty") return;
    const partFiles = await readDraftParts(draft.id);
    if (this.state.stage !== "empty") return;
    // Support both separate part blobs and older drafts that stored part.file inline.
    const work: Work = {
      ...draft.value,
      parts: draft.value.parts.map((part) => {
        if (part.state === "read") return { ...part, file: EMPTY_BLOB };
        const file = partFiles.get(part.id);
        if (file) return { ...part, file };
        return part.file instanceof Blob ? part : { ...part, file: EMPTY_BLOB };
      }),
    };
    const inlineUnread = work.parts.filter((part) => part.state !== "read" && part.file.size > 0 && !partFiles.has(part.id));
    if (inlineUnread.length > 0) void keepDraftParts(draft.id, inlineUnread);
    this.draftId = draft.id;
    draft.faces?.forEach(([n, face]) => this.savedFaces.set(n, face));
    this.set({ stage: "working", title: work.title, language: work.language, work });
    const { phase, parts, read } = work;
    if (phase === "trouble") return;
    if (parts.length === 0 && Object.keys(read).length === 0) return this.stop();
    this.run((signal) => this.read(signal));
  }
}

/** Picks a fallback title from the first readable line, never from a lone page number. */
function fallbackTitle(pages: BookPage[]): string {
  const first = pages.find((p) => p.text.trim());
  if (!first) return "";
  const heading = first.blocks?.find((b) => b.kind === "heading");
  if (heading) {
    const text = first.text.slice(heading.range[0], heading.range[1]).trim();
    if (text && !isPageNumberLine(text)) return titleFromText(text);
  }
  const line = first.text.split("\n").map((l) => l.trim()).find((l) => l.length > 0 && !isPageNumberLine(l));
  return line ? titleFromText(line) : "";
}

class CutError extends Error {}

function mapTrouble(error: unknown): Trouble {
  const code = error instanceof ApiError ? error.code : "";
  if (code === "UNGROUNDED_GRAPH") return { heading: "The parts did not hold", words: `${why(error)} You can try once more, or choose other pages.`, fix: "map" };
  return { heading: "Not a book yet", words: `${why(error)} Your pages are read and kept, so trying again starts from there.`, fix: "map" };
}

/** Steps JPEG quality down and then scales down in a short loop until the photo fits within maxBytes. */
export async function fitPhoto(
  maxBytes: number,
  drawScale: (scale: number) => boolean,
  encode: (quality: number) => Promise<Blob | null>,
): Promise<Blob | null> {
  for (const scale of PHOTO_SCALES) {
    if (!drawScale(scale)) continue;
    for (const quality of PHOTO_QUALITIES) {
      const blob = await encode(quality);
      if (blob && blob.size <= maxBytes) return blob;
    }
  }
  return null;
}

/** Phone photos are often far over the limit and much larger than reading needs. */
async function shrinkPhoto(file: File): Promise<Blob | null> {
  let image: ImageBitmap | null = null;
  try {
    image = await createImageBitmap(file, { imageOrientation: "from-image" });
    const baseScale = Math.min(1, PHOTO_SIDE / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * baseScale));
    const height = Math.max(1, Math.round(image.height * baseScale));
    const base = document.createElement("canvas");
    base.width = width;
    base.height = height;
    try {
      const ctx = base.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(image, 0, 0, width, height);
      image.close();
      image = null;

      const small = document.createElement("canvas");
      try {
        let target = base;
        return await fitPhoto(
          MOST_PHOTO_BYTES,
          (scale) => {
            if (scale === 1) {
              target = base;
              return true;
            }
            small.width = Math.max(1, Math.round(width * scale));
            small.height = Math.max(1, Math.round(height * scale));
            const smallCtx = small.getContext("2d");
            if (!smallCtx) return false;
            smallCtx.drawImage(base, 0, 0, small.width, small.height);
            target = small;
            return true;
          },
          (quality) => new Promise<Blob | null>((resolve) => target.toBlob(resolve, "image/jpeg", quality)),
        );
      } finally {
        small.width = 0;
      }
    } finally {
      base.width = 0;
    }
  } catch {
    return null;
  } finally {
    image?.close();
  }
}

export const desk = new AddDesk();
