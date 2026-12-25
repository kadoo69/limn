import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { ExampleAnswer } from "@/lib/client/chapter";
import type { HardWord } from "@/lib/client/hardWords";
import type { Recording } from "@/lib/client/reader";
import type { BookGraph } from "@/lib/types";

const DATA = path.join(process.cwd(), "data");

/** The sample chapters that ship with the app, read once at build time. */
export async function listSamples(): Promise<BookGraph[]> {
  "use cache";
  const folder = path.join(DATA, "samples");
  const files = await readdir(folder).catch(() => [] as string[]);
  const names = files.filter((f) => f.endsWith(".json")).sort();
  const books = await Promise.all(names.map(async (f) => JSON.parse(await readFile(path.join(folder, f), "utf8")) as BookGraph));
  // The folder also holds the example answers, which are not a book.
  return books.filter((b) => Array.isArray(b.nodes) && Array.isArray(b.pages));
}

async function readJson(...parts: string[]): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path.join(DATA, ...parts), "utf8")) as unknown;
  } catch {
    return null;
  }
}

/** Example answers for one sample, labelled as examples wherever they are shown. */
export async function sampleExamples(bookId: string): Promise<ExampleAnswer[]> {
  "use cache";
  const all = (await readJson("samples", "examples.json")) as Record<string, ExampleAnswer[]> | null;
  return (all?.[bookId] ?? []).map(({ label, text }) => ({ label, text }));
}

/** The hard words of one sample, with what they mean where they stand. */
export async function sampleWords(bookId: string): Promise<HardWord[]> {
  "use cache";
  return ((await readJson("words", `${bookId}.json`)) as HardWord[] | null) ?? [];
}

/** The stairs and suggested objects of one sample. Each stair carries the line of the book that makes it. */
export interface Furnishing { joins: { from: string; to: string; why: string; quote: string }[]; objects: Record<string, { object: string; why: string }> }

export async function sampleFurnishing(bookId: string): Promise<Furnishing> {
  "use cache";
  const kept = (await readJson("citadel", `${bookId}.json`)) as Furnishing | null;
  return { joins: kept?.joins ?? [], objects: kept?.objects ?? {} };
}

/** Present only after `npm run record` has run against the real API. */
export async function readRecording(): Promise<Recording | null> {
  "use cache";
  const recording = (await readJson("replay.json")) as Recording | null;
  return recording && recording.steps.length > 0 ? recording : null;
}
