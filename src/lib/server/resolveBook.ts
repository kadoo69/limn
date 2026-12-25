import "server-only";

import fs from "node:fs";
import path from "node:path";
import type { BookGraph, BookRef, ConceptNode, Scene } from "@/lib/types";
import { groundGraph } from "@/lib/verify/grounding";
import { HttpError } from "./http";
import { BookGraphSchema, sanitizeTopics } from "./validate";

const DEFAULT_SAMPLES_DIR = path.resolve(process.cwd(), "data", "samples");
const SCENES_DIR = path.resolve(process.cwd(), "data", "scenes");
const SAMPLE_FILE_RE = /^([a-z0-9][a-z0-9_-]*)\.json$/;

export interface SampleBookLoader {
  listIds(): string[];
  loadSample(bookId: string): BookGraph;
  resolve(ref: BookRef): BookGraph;
  isAuthored(text: string): boolean;
}

function buildAllowList(samplesDir: string): Map<string, string> {
  const allowList = new Map<string, string>();
  let realDir: string;
  try {
    realDir = fs.realpathSync(samplesDir);
  } catch {
    return allowList;
  }

  let entries: string[];
  try {
    entries = fs.readdirSync(realDir);
  } catch {
    return allowList;
  }

  const prefix = realDir + path.sep;
  for (const entry of entries) {
    const match = SAMPLE_FILE_RE.exec(entry);
    if (!match) continue;
    const id = match[1];
    const candidate = path.resolve(realDir, entry);
    try {
      const realPath = fs.realpathSync(candidate);
      if (!realPath.startsWith(prefix)) continue;
      if (!fs.statSync(realPath).isFile()) continue;
      allowList.set(id, realPath);
    } catch {
      continue;
    }
  }
  return allowList;
}

const evenSpace = (text: string) => text.replace(/\s+/g, " ").trim();

function regroundBook(book: BookGraph): BookGraph {
  // Never trust grounded, pageNumber, or depth sent by the browser.
  const strippedNodes: ConceptNode[] = book.nodes.map((node) => ({
    ...node,
    grounded: false,
    pageNumber: null,
    depth: 0,
  }));

  const grounded = groundGraph({ nodes: strippedNodes, edges: book.edges }, book.pages);
  if (grounded.nodes.length === 0) {
    throw new HttpError(
      422,
      "UNGROUNDED_BOOK",
      "None of this chapter's ideas matched verbatim text in its pages.",
    );
  }

  const validIds = new Set(grounded.nodes.map((node) => node.id));
  const topics = book.topics ? sanitizeTopics(book.topics, validIds) : [];
  let edges = grounded.edges;
  if (topics.length > 0) {
    // Never keep edges that cross topic boundaries.
    const topicByNode = new Map<string, string>();
    for (const topic of topics) {
      for (const nodeId of topic.nodeIds) topicByNode.set(nodeId, topic.id);
    }
    edges = edges.filter((edge) => {
      const fromTopic = topicByNode.get(edge.from);
      return fromTopic !== undefined && fromTopic === topicByNode.get(edge.to);
    });
  }

  return {
    ...book,
    sourceType: book.sourceType === "sample" ? "text" : book.sourceType,
    nodes: grounded.nodes,
    edges,
    ...(topics.length > 0 ? { topics } : {}),
    droppedUngroundedCount: grounded.dropped.length,
  };
}

export function createSampleBookLoader(samplesDir: string): SampleBookLoader {
  const allowList = buildAllowList(samplesDir);
  const parsedCache = new Map<string, BookGraph>();
  let authored: { lines: Set<string>; pages: string } | null = null;

  function loadSample(bookId: string): BookGraph {
    // Only entries discovered from readdir can be read; user input never touches the path.
    const safePath = allowList.get(bookId);
    if (!safePath) {
      throw new HttpError(404, "BOOK_NOT_FOUND", "That sample book was not found.");
    }

    const cached = parsedCache.get(bookId);
    if (cached) return cached;

    let raw: unknown;
    try {
      raw = JSON.parse(fs.readFileSync(safePath, "utf8")) as unknown;
    } catch {
      throw new HttpError(500, "SAMPLE_UNREADABLE", "Could not read that sample book.");
    }

    const parsed = BookGraphSchema.safeParse(raw);
    if (!parsed.success) {
      throw new HttpError(500, "SAMPLE_INVALID", "That sample book file is invalid.");
    }

    parsedCache.set(bookId, parsed.data);
    return parsed.data;
  }

  function listIds(): string[] {
    return [...allowList.keys()].sort();
  }

  function resolve(ref: BookRef): BookGraph {
    if ("bookId" in ref) {
      return loadSample(ref.bookId);
    }
    return regroundBook(ref.book);
  }

  /** True for a line written for a sample book, or words printed in one. */
  function isAuthored(text: string): boolean {
    if (!authored) {
      const set = new Set<string>();
      let pages = "";
      for (const id of allowList.keys()) {
        try {
          const book = loadSample(id);
          pages += `${evenSpace(book.pages.map((page) => page.text).join(" "))}\n`;
          for (const node of book.nodes) {
            set.add(node.keyMechanism.trim());
            set.add(node.questions.open.trim());
            set.add(node.questions.narrower.trim());
            set.add(node.questions.devil.trim());
            set.add(node.questions.fresh.trim());
          }
          for (const topic of book.topics ?? []) {
            set.add(topic.question.trim());
          }
        } catch {
          continue;
        }
      }
      authored = { lines: set, pages };
    }
    return authored.lines.has(text.trim()) || authored.pages.includes(evenSpace(text));
  }

  return { listIds, loadSample, resolve, isAuthored };
}

let defaultLoader: SampleBookLoader | null = null;

function getDefaultLoader(): SampleBookLoader {
  if (!defaultLoader) {
    defaultLoader = createSampleBookLoader(DEFAULT_SAMPLES_DIR);
  }
  return defaultLoader;
}

export function listSampleIds(): string[] {
  return getDefaultLoader().listIds();
}

/** Every sample on the shelf. The folder also holds files that are not books, and those are passed over. */
export function listBooks(): BookGraph[] {
  return listSampleIds().flatMap((bookId) => {
    try {
      return [getDefaultLoader().loadSample(bookId)];
    } catch {
      return [];
    }
  });
}

export function resolveBook(ref: BookRef): BookGraph {
  return getDefaultLoader().resolve(ref);
}

let sceneLines: Set<string> | null = null;

function loadSceneLines(): Set<string> {
  const lines = new Set<string>();
  let names: string[];
  try {
    names = fs.readdirSync(SCENES_DIR);
  } catch {
    return lines;
  }
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    try {
      const scene = JSON.parse(fs.readFileSync(path.join(SCENES_DIR, name), "utf8")) as Scene;
      for (const line of scene.lines) lines.add(line.text.trim());
    } catch {
      continue;
    }
  }
  return lines;
}

/** Words that ship with the app and are the same for every reader: the sample books and the lines of the scenes. */
export function isAuthoredText(text: string): boolean {
  sceneLines ??= loadSceneLines();
  return sceneLines.has(text.trim()) || getDefaultLoader().isAuthored(text);
}
