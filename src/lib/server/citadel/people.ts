import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { lightOf } from "@/lib/citadel/lamps";
import { planOf } from "@/lib/citadel/plan";
import { at, nodeIdsOf, roomsOpenTo } from "@/lib/citadel/rooms";
import {
  CITADEL_ID, MAX_PEOPLE, MAX_SHARED_BOOK_BYTES, SECRET, SECRET_HEADER,
  type CitadelView, type Friend, type Invitation, type JoinCitadel, type Lamps, type MakeCitadel, type MadeCitadel, type PutRoom, type Rooms, type SharedBook, type Things,
} from "@/lib/citadel/types";
import {
  MAX_HIGHLIGHTS, MAX_NOTES,
  type Marks, type MarksChange, type PageNote, type PageView, type Place,
} from "@/lib/together/types";
import type { BookGraph, ConceptNode } from "@/lib/types";
import { findPassage, normalizeText } from "@/lib/verify/grounding";
import { HttpError } from "../http";
import { listBooks } from "../resolveBook";
import { pageViewFor, personKey, togetherHub } from "../together/hub";
import { citadelStore, type StoredCitadel, type StoredPerson } from "./store";

/** Fits four people with MAX_HIGHLIGHTS and MAX_NOTES, even in three-byte Indic scripts, plus palace rooms. */
const MAX_CITADEL_BYTES = 8 * 1024 * 1024;
/** Refresh a shared book's last-opened time at most once an hour so polls do not write on every tick. */
const TOUCH_EVERY_MS = 60 * 60 * 1000;
/** Matches groundGraph so a shared node cannot pass a trivial one-word quote. */
const MIN_SHARED_PASSAGE = 25;

const books = new Map<string, Set<string>>();

/** The rooms of a sample book. */
function roomsIn(bookId: string): Set<string> {
  if (books.size === 0) for (const book of listBooks()) books.set(book.id, new Set(nodeIdsOf(planOf(book))));
  const rooms = books.get(bookId);
  if (!rooms) throw new HttpError(404, "BOOK_NOT_FOUND", "Only the books on the shelf can be read together.");
  return rooms;
}

function roomsFor(citadel: StoredCitadel): Set<string> {
  return citadel.nodeIds ? new Set(citadel.nodeIds) : roomsIn(citadel.bookId);
}

function checkRooms(rooms: Set<string>, nodeIds: string[]) {
  if (!nodeIds.every((id) => rooms.has(id))) throw new HttpError(400, "NO_SUCH_ROOM", "That room is not in this book.");
}

/** Verifies every node's passage stands on its page and checks the 400 KB limit before keeping a shared book. */
function prepareSharedBook(raw: SharedBook, bookId: string): BookGraph {
  if (Buffer.byteLength(JSON.stringify(raw), "utf8") > MAX_SHARED_BOOK_BYTES) {
    throw new HttpError(413, "BOOK_TOO_LARGE", "This book is too big to share.");
  }
  const byPage = new Map(raw.pages.map((p) => [p.page, p]));
  const nodes: ConceptNode[] = raw.nodes.map((node) => {
    const scope = node.pageNumber !== null ? (byPage.has(node.pageNumber) ? [byPage.get(node.pageNumber)!] : []) : raw.pages;
    const match = findPassage(node.verbatimPassage, scope);
    if (!match || normalizeText(match.text).length < MIN_SHARED_PASSAGE) {
      throw new HttpError(400, "INVALID_PASSAGE", "Every passage must appear on its page.");
    }
    return {
      ...node,
      questions: { ...node.questions },
      verbatimPassage: match.text,
      pageNumber: match.page,
      grounded: true,
      depth: 0,
    };
  });
  const book: BookGraph = {
    id: bookId,
    title: raw.title,
    chapter: raw.chapter,
    sourceType: "text",
    mapAuthor: "",
    language: raw.language,
    ...(raw.kind ? { kind: raw.kind } : {}),
    ...(raw.people ? { people: raw.people } : {}),
    pages: raw.pages,
    nodes,
    edges: [],
    ...(raw.topics && raw.topics.length > 0 ? { topics: raw.topics } : {}),
    droppedUngroundedCount: 0,
  };
  if (Buffer.byteLength(JSON.stringify(book), "utf8") > MAX_SHARED_BOOK_BYTES) {
    throw new HttpError(413, "BOOK_TOO_LARGE", "This book is too big to share.");
  }
  return book;
}

async function touchIfStale(citadel: StoredCitadel): Promise<void> {
  if (!citadel.bookId.startsWith("shared-")) return;
  const now = Date.now();
  if (now - (citadel.touched ?? citadel.made) < TOUCH_EVERY_MS) return;
  await citadelStore().change(citadel.id, (c) => ({ keep: { ...c, touched: now }, give: null }));
}

const nothingHere = () => new HttpError(404, "CITADEL_NOT_FOUND", "There is no palace at this link.");

function checkId(id: string): string {
  if (!CITADEL_ID.test(id)) throw nothingHere();
  return id;
}

/** The hash of the secret this request carries. Nothing past this line ever holds the secret itself. */
export function hashOf(req: Request): string {
  const secret = req.headers.get(SECRET_HEADER) ?? "";
  if (!SECRET.test(secret)) throw new HttpError(401, "NO_SECRET", "This browser has no key to this palace.");
  return createHash("sha256").update(secret).digest("hex");
}

/** Looks at everybody each time, so how long it takes says nothing about who matched. */
function personWith(citadel: StoredCitadel, hash: string): StoredPerson | null {
  const given = Buffer.from(hash, "hex");
  let found: StoredPerson | null = null;
  for (const person of citadel.people) if (timingSafeEqual(Buffer.from(person.hash, "hex"), given)) found = person;
  return found;
}

function mustBeInside(citadel: StoredCitadel, hash: string): StoredPerson {
  const me = personWith(citadel, hash);
  if (!me) throw new HttpError(403, "NOT_INSIDE", "You are not in this palace.");
  return me;
}

function asFriend(person: StoredPerson, me: StoredPerson, now: number): Friend {
  const lamps: Friend["lamps"] = {};
  for (const [nodeId, lamp] of Object.entries(person.lamps)) {
    const lit = lightOf(lamp, now);
    // A lamp that is out is left unsaid. Its being there at all would tell that the friend tried and had lost it.
    if (lit !== "out") lamps[nodeId] = lit;
  }
  return { name: person.name, tint: person.tint, lamps, rooms: roomsOpenTo(me.rooms, person.rooms) };
}

/** Built field by field, so a hash or a friend's dates cannot slip out with the rest. */
function viewFor(citadel: StoredCitadel, me: StoredPerson): CitadelView {
  const now = Date.now();
  return {
    id: citadel.id,
    bookId: citadel.bookId,
    me: { name: me.name, tint: me.tint, rooms: me.rooms, lamps: me.lamps },
    friends: citadel.people.filter((p) => p !== me).sort((a, b) => a.tint - b.tint).map((p) => asFriend(p, me, now)),
  };
}

async function change<T>(id: string, work: (citadel: StoredCitadel) => { keep: StoredCitadel | null; give: T }): Promise<T> {
  const done = await citadelStore().change(checkId(id), (citadel) => {
    const next = work(citadel);
    if (next.keep && Buffer.byteLength(JSON.stringify(next.keep), "utf8") > MAX_CITADEL_BYTES) {
      throw new HttpError(413, "CITADEL_FULL", "This palace cannot hold any more.");
    }
    return next;
  });
  if (!done) throw nothingHere();
  return done.give;
}

/** Changes the person who asked and nobody else. */
const changeMe = (id: string, hash: string, work: (me: StoredPerson, citadel: StoredCitadel) => StoredPerson) =>
  change(id, (citadel) => {
    const me = mustBeInside(citadel, hash);
    const next = work(me, citadel);
    const keep: StoredCitadel = { ...citadel, touched: Date.now(), people: citadel.people.map((p) => (p === me ? next : p)) };
    return { keep, give: viewFor(keep, next) };
  });

/** A lamp needs a room to hang in. */
const lampsIn = (rooms: Rooms, lamps: Lamps): Lamps =>
  Object.fromEntries(Object.entries(lamps).filter(([nodeId]) => at(rooms, nodeId) !== undefined));

/** An empty citadel. Whoever made it then joins like anybody else, so a lost answer strands nobody's words. */
export async function makeCitadel(input: string | MakeCitadel): Promise<MadeCitadel> {
  if (typeof input === "string" || "bookId" in input) {
    const bookId = typeof input === "string" ? input : input.bookId;
    roomsIn(bookId);
    const id = randomBytes(16).toString("hex");
    if (!(await citadelStore().add({ id, bookId, made: Date.now(), people: [] }))) {
      throw new HttpError(503, "NO_SPACE", "There is no space for another shared palace just now. Yours is still in this browser.");
    }
    return { id };
  }
  const bookId = `shared-${randomBytes(8).toString("hex")}`;
  const book = prepareSharedBook(input.book, bookId);
  const id = randomBytes(16).toString("hex");
  const now = Date.now();
  const citadel: StoredCitadel = {
    id,
    bookId,
    made: now,
    touched: now,
    bookTitle: book.title,
    nodeIds: book.nodes.map((n) => n.id),
    people: [],
  };
  if (!(await citadelStore().add(citadel, book))) {
    throw new HttpError(503, "NO_SPACE", "There is no space for another shared palace just now. Yours is still in this browser.");
  }
  return { id, bookId };
}

export async function invitationTo(id: string): Promise<Invitation> {
  const citadel = await citadelStore().read(checkId(id));
  if (!citadel) throw nothingHere();
  await touchIfStale(citadel);
  return {
    bookId: citadel.bookId,
    names: citadel.people.map((p) => p.name),
    full: citadel.people.length >= MAX_PEOPLE,
    ...(citadel.bookTitle ? { title: citadel.bookTitle } : {}),
  };
}

/** Comes in with everything made alone. Asking twice with one secret is one person, so a lost answer can be asked for again. */
export async function joinCitadel(id: string, hash: string, { bookId, name, ...brought }: JoinCitadel): Promise<CitadelView> {
  const done = await change(id, (citadel) => {
    if (citadel.bookId !== bookId) throw new HttpError(409, "OTHER_BOOK", "This link is for another book.");
    checkRooms(roomsFor(citadel), [...Object.keys(brought.rooms), ...Object.keys(brought.lamps)]);
    const before = personWith(citadel, hash);
    if (!before && citadel.people.length >= MAX_PEOPLE) throw new HttpError(409, "FULL", "Four people are already reading here.");
    const taken = citadel.people.map((p) => p.tint);
    const free = Array.from({ length: MAX_PEOPLE }, (_, tint) => tint).find((tint) => !taken.includes(tint)) ?? 0;
    const rooms = { ...before?.rooms, ...brought.rooms };
    const me: StoredPerson = {
      hash,
      name,
      tint: before?.tint ?? free,
      rooms,
      lamps: lampsIn(rooms, { ...before?.lamps, ...brought.lamps }),
      ...(before?.marks ? { marks: before.marks } : {}),
    };
    const keep: StoredCitadel = {
      ...citadel,
      touched: Date.now(),
      rev: (citadel.rev ?? 0) + 1,
      people: [...citadel.people.filter((p) => p !== before), me],
    };
    return { keep, give: { view: viewFor(keep, me), citadel: keep } };
  });
  await togetherHub().broadcastPage(done.citadel);
  return done.view;
}

export async function readCitadel(id: string, hash: string): Promise<CitadelView> {
  const citadel = await citadelStore().read(checkId(id));
  if (!citadel) throw nothingHere();
  const me = mustBeInside(citadel, hash);
  await touchIfStale(citadel);
  return viewFor(citadel, me);
}

/** Hands a member the brought book kept beside this link. Strangers without a member key get 401 or 403. */
export async function readSharedBook(id: string, hash: string): Promise<BookGraph> {
  const { citadel } = await readMember(id, hash);
  const book = await citadelStore().readBook(citadel.id);
  if (!book) throw new HttpError(404, "BOOK_NOT_FOUND", "There is no book at this link.");
  return book;
}

export const putRoom = (id: string, hash: string, { nodeId, room }: PutRoom) =>
  changeMe(id, hash, (me, citadel) => {
    checkRooms(roomsFor(citadel), [nodeId]);
    return { ...me, rooms: { ...me.rooms, [nodeId]: room } };
  });

export const putLamps = (id: string, hash: string, lamps: Lamps) =>
  changeMe(id, hash, (me, citadel) => {
    checkRooms(roomsFor(citadel), Object.keys(lamps));
    return { ...me, lamps: lampsIn(me.rooms, { ...me.lamps, ...lamps }) };
  });

const marksOf = (person: StoredPerson): Marks => ({
  highlights: [...(person.marks?.highlights ?? [])],
  notes: [...(person.marks?.notes ?? [])],
});

const replacePerson = (people: StoredPerson[], me: StoredPerson, next: StoredPerson) =>
  people.map((p) => (p === me ? next : p));

/** Removes replies whose target note is no longer on this link, across any depth of replies. */
function pruneOrphanReplies(people: StoredPerson[]): StoredPerson[] {
  const alive = new Set<string>();
  for (const p of people) for (const n of p.marks?.notes ?? []) alive.add(n.id);
  let current = people;
  let removed = true;
  while (removed) {
    removed = false;
    current = current.map((p) => {
      if (!p.marks || p.marks.notes.length === 0) return p;
      const notes = p.marks.notes.filter((n) => {
        if (n.to === null || alive.has(n.to)) return true;
        alive.delete(n.id);
        removed = true;
        return false;
      });
      return notes.length === p.marks.notes.length ? p : { ...p, marks: { ...p.marks, notes } };
    });
  }
  return current;
}

function putById<T extends { id: string }>(list: T[], item: T, max: number, code: string, message: string): T[] {
  const index = list.findIndex((entry) => entry.id === item.id);
  if (index >= 0) return list.map((entry, i) => (i === index ? item : entry));
  if (list.length >= max) throw new HttpError(400, code, message);
  return [...list, item];
}

function checkNotePut(people: StoredPerson[], me: StoredPerson, note: PageNote): void {
  const parents = new Map<string, string | null>();
  for (const person of people) {
    for (const existing of person.marks?.notes ?? []) {
      if (person !== me && existing.id === note.id) {
        throw new HttpError(409, "NOTE_EXISTS", "That note belongs to someone else.");
      }
      parents.set(existing.id, existing.to);
    }
  }
  if (note.to === null) return;
  if (note.to === note.id || !parents.has(note.to)) {
    throw new HttpError(400, "INVALID_REPLY", "That note is no longer here.");
  }
  // Walk up the reply chain so editing a note cannot form a cycle.
  const seen = new Set<string>([note.id]);
  let cursor: string | null = note.to;
  while (cursor !== null) {
    if (seen.has(cursor)) throw new HttpError(400, "INVALID_REPLY", "A reply cannot loop back to itself.");
    seen.add(cursor);
    cursor = parents.get(cursor) ?? null;
  }
}

/** Hands the person everything of theirs and keeps none of it. The last one out takes the citadel down. */
export async function leaveCitadel(id: string, hash: string): Promise<Things> {
  const done = await change(id, (citadel) => {
    const me = mustBeInside(citadel, hash);
    const remaining = pruneOrphanReplies(citadel.people.filter((p) => p !== me));
    const keep: StoredCitadel | null = remaining.length > 0 ? { ...citadel, touched: Date.now(), rev: (citadel.rev ?? 0) + 1, people: remaining } : null;
    return {
      keep,
      give: { back: { rooms: me.rooms, lamps: me.lamps }, leftKey: personKey(citadel.id, me.hash), citadel: keep },
    };
  });
  await togetherHub().removePerson(id, done.leftKey);
  if (done.citadel) await togetherHub().broadcastPage(done.citadel);
  return done.back;
}

export async function readMember(id: string, hash: string): Promise<{ citadel: StoredCitadel; me: StoredPerson }> {
  const citadel = await citadelStore().read(checkId(id));
  if (!citadel) throw nothingHere();
  const me = mustBeInside(citadel, hash);
  await touchIfStale(citadel);
  return { citadel, me };
}

export async function readPage(id: string, hash: string): Promise<PageView> {
  const { citadel, me } = await readMember(id, hash);
  return pageViewFor(citadel, me);
}

export async function putMarks(id: string, hash: string, changeReq: MarksChange): Promise<{ rev: number }> {
  const done = await change(id, (citadel) => {
    const me = mustBeInside(citadel, hash);
    const mine = marksOf(me);
    let people = citadel.people;
    let mutated = true;
    let prunedOther = false;

    if ("put" in changeReq) {
      if ("highlight" in changeReq.put) {
        const highlights = putById(mine.highlights, changeReq.put.highlight, MAX_HIGHLIGHTS, "TOO_MANY_HIGHLIGHTS", `At most ${MAX_HIGHLIGHTS} highlights are allowed.`);
        people = replacePerson(citadel.people, me, { ...me, marks: { ...mine, highlights } });
      } else {
        checkNotePut(citadel.people, me, changeReq.put.note);
        const notes = putById(mine.notes, changeReq.put.note, MAX_NOTES, "TOO_MANY_NOTES", `At most ${MAX_NOTES} notes are allowed.`);
        people = replacePerson(citadel.people, me, { ...me, marks: { ...mine, notes } });
      }
    } else if ("highlight" in changeReq.drop) {
      const dropId = changeReq.drop.highlight;
      const highlights = mine.highlights.filter((h) => h.id !== dropId);
      if (highlights.length === mine.highlights.length) {
        if (citadel.people.some((p) => p !== me && (p.marks?.highlights ?? []).some((h) => h.id === dropId))) {
          throw new HttpError(403, "NOT_YOURS", "You can only remove your own highlights.");
        }
        mutated = false;
      } else {
        people = replacePerson(citadel.people, me, { ...me, marks: { ...mine, highlights } });
      }
    } else {
      const dropId = changeReq.drop.note;
      const notes = mine.notes.filter((n) => n.id !== dropId);
      if (notes.length === mine.notes.length) {
        if (citadel.people.some((p) => p !== me && (p.marks?.notes ?? []).some((n) => n.id === dropId))) {
          throw new HttpError(403, "NOT_YOURS", "You can only remove your own notes.");
        }
        mutated = false;
      } else {
        people = pruneOrphanReplies(replacePerson(citadel.people, me, { ...me, marks: { ...mine, notes } }));
        prunedOther = people.some((p, i) => {
          const before = citadel.people[i];
          return before !== undefined && before !== me && (p.marks?.notes.length ?? 0) !== (before.marks?.notes.length ?? 0);
        });
      }
    }

    const key = personKey(citadel.id, me.hash);
    if (!mutated) return { keep: citadel, give: { rev: citadel.rev ?? 0, key, citadel: null as StoredCitadel | null, prunedOther: false } };
    const rev = (citadel.rev ?? 0) + 1;
    const keep: StoredCitadel = { ...citadel, touched: Date.now(), rev, people };
    return { keep, give: { rev, key, citadel: keep, prunedOther } };
  });

  if (done.citadel) {
    if (done.prunedOther) await togetherHub().broadcastPage(done.citadel);
    else await togetherHub().broadcastMarks(done.citadel.id, done.key, done.rev, changeReq);
  }
  return { rev: done.rev };
}

export async function putPlace(id: string, hash: string, place: Place): Promise<Record<string, never>> {
  // Only the secret leads to the key, and only somebody inside has a stream. So a move, which is sent again and again, reads no file.
  const citadelId = checkId(id);
  if (!(await togetherHub().move(citadelId, personKey(citadelId, hash), place))) await readMember(citadelId, hash);
  return {};
}
