import type { BookGraph, ConceptNode, StoryPerson } from "@/lib/types";
import { blocksOfNode, type LaidBlock } from "./pageLayout";
import { passLine } from "./passed";
import { partOfNode, type Part } from "./sittings";
import { asStored } from "./typeset";

/** A story is read for itself. Nothing in it is asked, weighed or counted. */
export const isStory = (book: Pick<BookGraph, "kind">): boolean => book.kind === "story";

// What has been read of a story is kept with the ideas that have been passed, under these names.
const partMark = (part: Part) => `part:${part.topic.id}`;
const personMark = (name: string) => `who:${name}`;

export const isRead = (part: Part, passed: string[]): boolean => passed.includes(partMark(part));

/** What a part is called. The book's own headings are printed anyway. A name that somebody gave it later may give the scene away, so it is shown once the part has been read. */
export function nameOf(parts: Part[], part: Part, passed: string[], numbered: (n: number) => string): string {
  return part.topic.fromBook || isRead(part, passed) ? part.topic.title : numbered(parts.indexOf(part) + 1);
}

const flat = (text: string) => asStored(text).replace(/\s+/g, " ").trim();
/** Made once for each person, because the page layout remembers where a passage stands by its object. */
const passages = new WeakMap<StoryPerson, ConceptNode>();
function passageOf(person: StoryPerson): ConceptNode {
  const known = passages.get(person) ?? {
    id: personMark(person.name), title: person.name, summary: "", keyMechanism: "", commonMisconception: "", verbatimPassage: person.passage, pageNumber: person.page,
    grounded: true, depth: 0, questions: { open: "", narrower: "", devil: "", fresh: "" },
  };
  passages.set(person, known);
  return known;
}

/** The sentence somebody first appears in, or null when it is not in these blocks. */
function sentenceOf(book: BookGraph, blocks: LaidBlock[], person: StoryPerson): string | null {
  const line = flat(person.passage);
  const place = line ? blocksOfNode(book, blocks, passageOf(person)) : null;
  if (!place) return null;
  const all = blocks.slice(place[0], place[1] + 1).flatMap((b) => b.rows.flat()).flatMap((c) => c.sentences.map((text, i) => ({ key: `${c.key}/${i}`, text: flat(text) })));
  // Words that run over two sentences begin in the first of them.
  const begins = (text: string) => text.includes(line) || (text.length > 1 && (line.startsWith(text) || text.endsWith(line.slice(0, 24))));
  return (all.find((one) => one.text.includes(line)) ?? all.find((one) => begins(one.text)) ?? all[0])?.key ?? null;
}

/** For each sentence that finishes something in these blocks, what has been read once it has been read: a person met, or a whole part with its windows. */
export function storyEnds(book: BookGraph, parts: Part[], blocks: LaidBlock[]): Map<string, string[]> {
  const ends = new Map<string, string[]>();
  const add = (at: string | null | undefined, marks: string[]) => { if (at) ends.set(at, [...(ends.get(at) ?? []), ...marks]); };
  for (const person of book.people ?? []) add(sentenceOf(book, blocks, person), [personMark(person.name)]);
  const here = new Set(blocks.map((b) => b.key));
  for (const part of parts) {
    const end = part.blocks.at(-1);
    if (!end || !here.has(end.key)) continue;
    const last = end.rows.flat().flatMap((c) => c.sentences.flatMap((text, i) => (text.trim() ? [`${c.key}/${i}`] : []))).at(-1);
    add(last, marksOf(book, parts, part));
  }
  return ends;
}

const marksOf = (book: BookGraph, parts: Part[], part: Part) =>
  [partMark(part), ...book.nodes.filter((n) => (partOfNode(book, parts, n.id) ?? parts.find((p) => p.topic.nodeIds.includes(n.id))) === part).map((n) => n.id)];

/** The reader turned the page at the end of a part, so all of it has been read. */
export const passPart = (book: BookGraph, parts: Part[], part: Part) => marksOf(book, parts, part).forEach((mark) => passLine(book.id, mark));

/** What a reader who comes back is told of the part right before this one, or null when they have not read it. */
export const recapBefore = ({ recaps }: Told, parts: Part[], part: Part | null) =>
  recaps.findLast((one) => part !== null && parts.indexOf(one.part) < parts.indexOf(part)) ?? null;

export interface Met { person: StoryPerson; /** The sentence they first appear in. */ at: string | null }
export interface Told { recaps: { part: Part; recap: string }[]; people: Met[] }

/** Everything a reader may be told again. Only what they have read comes in here, so nothing that is still ahead can come out. */
export function toldSoFar(book: BookGraph, parts: Part[], passed: string[]): Told {
  const recaps = parts.flatMap((part) => (part.topic.recap?.trim() && isRead(part, passed) ? [{ part, recap: part.topic.recap.trim() }] : []));
  const people = (book.people ?? []).flatMap((person): Met[] => {
    const met = passed.includes(personMark(person.name));
    const home = parts.find((p) => sentenceOf(book, p.blocks, person) !== null) ?? parts.findLast((p) => p.blocks.some((b) => b.page <= person.page));
    if (!home || !(met || isRead(home, passed))) return [];
    return [{ person, at: sentenceOf(book, home.blocks, person) }];
  });
  return { recaps, people };
}

/** The part to open next: the one that was open, if it is not read to its end, then the first unread one after it, then the first unread one. Null when all of it has been read. */
export function nextInStory(parts: Part[], passed: string[], place: string | null): Part | null {
  const at = parts.findIndex((p) => p.topic.id === place);
  const left = (p: Part) => !isRead(p, passed);
  return (at >= 0 ? parts.slice(at).find(left) : undefined) ?? parts.find(left) ?? null;
}

const SHORT = 36;
const LONG = 170;

/** How the story begins, in its own words: the first sentence, or as many as make a line. */
export function openingLine(parts: Part[]): string | null {
  const sentences = parts[0]?.blocks.find((b) => b.kind === "text")?.rows[0]?.[0]?.sentences ?? [];
  let line = "";
  for (const one of sentences) {
    if (line.trim().length >= SHORT) break;
    line += one;
  }
  line = line.trim();
  if (!line) return null;
  return line.length > LONG ? `${line.slice(0, line.lastIndexOf(" ", LONG))} …` : line;
}
