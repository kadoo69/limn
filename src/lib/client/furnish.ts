import { checkObjects, joinsFor, objectsFor, type Furnishing } from "@/lib/citadel/furnish";
import { palaceBook, type PalaceBook } from "@/lib/citadel/book";
import { topicsOf } from "@/lib/graph/topics";
import type { BookGraph } from "@/lib/types";
import { api } from "./api";
import { isStory } from "./story";
import { dropFurnishing, keepFurnishing, readFurnishing, readShelf } from "./storage";

/** A chapter that could not be furnished after this many tries keeps its plain choice. */
const TRIES = 3;
const asked = new Set<string>();

/**
 * Asks once for the objects and stairs of an added chapter, after the reader has it open. Nothing waits for the
 * answer, and a palace that is on the screen does not change: it is there the next time the page is loaded.
 */
export async function furnishOnce(book: BookGraph): Promise<void> {
  // The windows of a story light by themselves, so nothing is put in them.
  if (isStory(book)) return;
  const before = readFurnishing(book.id);
  if (asked.has(book.id) || before?.done || (before?.tries ?? 0) >= TRIES) return;
  asked.add(book.id);
  try {
    if (!(await api.health()).live) return;
    const part = new Map(topicsOf(book).flatMap((t, i) => t.nodeIds.map((id) => [id, i] as const)));
    const { objects, joins } = await api.furnish({
      title: book.title, language: book.language, pages: book.pages.map(({ page, text }) => ({ page, text })),
      ideas: book.nodes.map((n) => ({ id: n.id, title: n.title, line: n.verbatimPassage, page: n.pageNumber, part: part.get(n.id) ?? part.size })),
    });
    keepFurnishing(book.id, { tries: 0, done: { objects, joins } });
  } catch {
    keepFurnishing(book.id, { tries: (before?.tries ?? 0) + 1 });
  }
  // The chapter was taken off the shelf while the answer was on its way.
  if (!readShelf().some(({ id }) => id === book.id)) dropFurnishing(book.id);
}

/** What is kept in the browser may have been written by anything, so its shape is looked at again. */
function shaped(value: unknown): Partial<Furnishing> {
  if (typeof value !== "object" || value === null) return {};
  const { objects, joins } = value as { objects?: unknown; joins?: unknown };
  return {
    objects: typeof objects === "object" && objects !== null ? Object.fromEntries(Object.entries(objects).filter((e): e is [string, string] => typeof e[1] === "string")) : {},
    joins: Array.isArray(joins) ? joins.filter((j) => typeof j?.from === "string" && typeof j?.to === "string") : [],
  };
}

/** An added chapter as the palace needs it. */
export function ownPalaceBook(book: BookGraph): PalaceBook {
  const { objects = {}, joins } = shaped(readFurnishing(book.id)?.done);
  const chosen = objectsFor(book, checkObjects(book.nodes, Object.entries(objects).map(([id, object]) => ({ id, object }))));
  return palaceBook(book, joinsFor(book, joins), Object.fromEntries(Object.entries(chosen).map(([id, object]) => [id, { object }])));
}
