import type { BookGraph, BookPage, Lang } from "@/lib/types";
import { api, ApiError } from "./api";
import { pagesFromText } from "./chapter";
import { keepBook } from "./storage";

export const MAX_CHARS = 60_000;
const MAX_BYTES = 4 * 1024 * 1024;
const POLL_MS = 2_000;
const READ_LIMIT_MS = 5 * 60_000;
const PHOTO_SIDE = 2_400;

export type AddKind = "pdf" | "photo" | "text";
export type AddStep =
  | { step: "uploading"; share: number }
  | { step: "reading"; done: number; total: number }
  | { step: "mapping" };

export interface NewChapter { kind: AddKind; title: string; language: Lang; file: File | null; text: string }

/** Problems the reader can fix, in words they can act on. */
export function problemWith(chapter: NewChapter): string | null {
  if (chapter.title.trim() === "") return "Give the chapter a title.";
  if (chapter.kind === "text") {
    if (chapter.text.trim().length < 400) return "Paste at least a few paragraphs, so there are ideas to map.";
    if (chapter.text.length > MAX_CHARS) return "That is over 60,000 characters. Paste one chapter at a time.";
    return null;
  }
  if (!chapter.file) return chapter.kind === "pdf" ? "Choose a PDF." : "Choose a photo of the page.";
  if (chapter.kind === "pdf" && chapter.file.size > MAX_BYTES) return "That PDF is over 4 MB. Export just the chapter and try again.";
  return null;
}

export async function addChapter(chapter: NewChapter, onStep: (step: AddStep) => void, signal: AbortSignal): Promise<BookGraph> {
  const pages = chapter.kind === "text" ? pagesFromText(chapter.text.trim()) : await readFile(chapter, onStep, signal);
  if (pages.every((p) => p.text.trim() === "")) throw new ApiError("EMPTY", 422, "No text was found in that file. Try a sharper photo or a PDF with real pages.");
  onStep({ step: "mapping" });
  const { book } = await api.compile(
    { title: chapter.title.trim(), pages, language: chapter.language, sourceType: chapter.kind },
    signal,
  );
  const kept = keepBook(book);
  if (!kept) throw new ApiError("STORAGE", 422, "This browser has no room left for another chapter.");
  return kept;
}

async function readFile(chapter: NewChapter, onStep: (step: AddStep) => void, signal: AbortSignal): Promise<BookPage[]> {
  if (!chapter.file) return [];
  const file = chapter.kind === "photo" ? await shrinkPhoto(chapter.file) : chapter.file;
  onStep({ step: "uploading", share: 0 });
  const { jobId } = await api.ingestStart(file, chapter.language, (share) => onStep({ step: "uploading", share }), signal);
  const startedAt = Date.now();
  while (Date.now() - startedAt < READ_LIMIT_MS) {
    const status = await api.ingestStatus(jobId, signal);
    if (status.status === "done") return status.pages;
    if (status.status === "failed") throw new ApiError("INGEST", 422, status.message);
    onStep({ step: "reading", done: status.pagesDone, total: status.pagesTotal });
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new ApiError("TIMEOUT", 0, "");
}

/** Phone photos are often far over the limit and much larger than reading needs. */
async function shrinkPhoto(file: File): Promise<File> {
  try {
    const image = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, PHOTO_SIDE / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (blob && blob.size <= MAX_BYTES) return new File([blob], "page.jpg", { type: "image/jpeg" });
  } catch {
    // Fall through: a small original can still go as it is.
  }
  if (file.size <= MAX_BYTES) return file;
  throw new ApiError("PHOTO", 422, "That photo could not be made small enough. Try a JPEG under 4 MB.");
}
