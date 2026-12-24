import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { lightOf } from "@/lib/citadel/lamps";
import { planOf } from "@/lib/citadel/plan";
import { at, nodeIdsOf, roomsOpenTo } from "@/lib/citadel/rooms";
import {
  CITADEL_ID, MAX_PEOPLE, SECRET, SECRET_HEADER,
  type CitadelView, type Friend, type Invitation, type JoinCitadel, type Lamps, type MadeCitadel, type PutRoom, type Rooms, type Things,
} from "@/lib/citadel/types";
import { HttpError } from "../http";
import { listBooks } from "../resolveBook";
import { citadelStore, type StoredCitadel, type StoredPerson } from "./store";

const MAX_CITADEL_BYTES = 256 * 1024;

const books = new Map<string, Set<string>>();

/** The rooms of a sample book. An added chapter is never here, so it cannot be shared. */
function roomsIn(bookId: string): Set<string> {
  if (books.size === 0) for (const book of listBooks()) books.set(book.id, new Set(nodeIdsOf(planOf(book))));
  const rooms = books.get(bookId);
  if (!rooms) throw new HttpError(404, "BOOK_NOT_FOUND", "Only the books on the shelf can be read together.");
  return rooms;
}

function checkRooms(bookId: string, nodeIds: string[]) {
  const rooms = roomsIn(bookId);
  if (!nodeIds.every((id) => rooms.has(id))) throw new HttpError(400, "NO_SUCH_ROOM", "That room is not in this book.");
}

const nothingHere = () => new HttpError(404, "CITADEL_NOT_FOUND", "There is no citadel at this link.");

function checkId(id: string): string {
  if (!CITADEL_ID.test(id)) throw nothingHere();
  return id;
}

/** The hash of the secret this request carries. Nothing past this line ever holds the secret itself. */
export function hashOf(req: Request): string {
  const secret = req.headers.get(SECRET_HEADER) ?? "";
  if (!SECRET.test(secret)) throw new HttpError(401, "NO_SECRET", "This browser has no key to this citadel.");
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
  if (!me) throw new HttpError(403, "NOT_INSIDE", "You are not in this citadel.");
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
      throw new HttpError(413, "CITADEL_FULL", "This citadel cannot hold any more.");
    }
    return next;
  });
  if (!done) throw nothingHere();
  return done.give;
}

/** Changes the person who asked and nobody else. */
const changeMe = (id: string, hash: string, work: (me: StoredPerson, bookId: string) => StoredPerson) =>
  change(id, (citadel) => {
    const me = mustBeInside(citadel, hash);
    const next = work(me, citadel.bookId);
    const keep = { ...citadel, people: citadel.people.map((p) => (p === me ? next : p)) };
    return { keep, give: viewFor(keep, next) };
  });

/** A lamp needs a room to hang in. */
const lampsIn = (rooms: Rooms, lamps: Lamps): Lamps =>
  Object.fromEntries(Object.entries(lamps).filter(([nodeId]) => at(rooms, nodeId) !== undefined));

/** An empty citadel. Whoever made it then joins like anybody else, so a lost answer strands nobody's words. */
export async function makeCitadel(bookId: string): Promise<MadeCitadel> {
  roomsIn(bookId);
  const id = randomBytes(16).toString("hex");
  if (!(await citadelStore().add({ id, bookId, made: Date.now(), people: [] }))) {
    throw new HttpError(503, "NO_SPACE", "There is no space for another shared citadel just now. Yours is still in this browser.");
  }
  return { id };
}

export async function invitationTo(id: string): Promise<Invitation> {
  const citadel = await citadelStore().read(checkId(id));
  if (!citadel) throw nothingHere();
  return { bookId: citadel.bookId, names: citadel.people.map((p) => p.name), full: citadel.people.length >= MAX_PEOPLE };
}

/** Comes in with everything made alone. Asking twice with one secret is one person, so a lost answer can be asked for again. */
export async function joinCitadel(id: string, hash: string, { bookId, name, ...brought }: JoinCitadel): Promise<CitadelView> {
  checkRooms(bookId, [...Object.keys(brought.rooms), ...Object.keys(brought.lamps)]);
  return change(id, (citadel) => {
    if (citadel.bookId !== bookId) throw new HttpError(409, "OTHER_BOOK", "This link is for another book.");
    const before = personWith(citadel, hash);
    if (!before && citadel.people.length >= MAX_PEOPLE) throw new HttpError(409, "FULL", "Four people are already reading here.");
    const taken = citadel.people.map((p) => p.tint);
    const free = Array.from({ length: MAX_PEOPLE }, (_, tint) => tint).find((tint) => !taken.includes(tint)) ?? 0;
    const rooms = { ...before?.rooms, ...brought.rooms };
    const me = { hash, name, tint: before?.tint ?? free, rooms, lamps: lampsIn(rooms, { ...before?.lamps, ...brought.lamps }) };
    const keep = { ...citadel, people: [...citadel.people.filter((p) => p !== before), me] };
    return { keep, give: viewFor(keep, me) };
  });
}

export async function readCitadel(id: string, hash: string): Promise<CitadelView> {
  const citadel = await citadelStore().read(checkId(id));
  if (!citadel) throw nothingHere();
  return viewFor(citadel, mustBeInside(citadel, hash));
}

export const putRoom = (id: string, hash: string, { nodeId, room }: PutRoom) =>
  changeMe(id, hash, (me, bookId) => {
    checkRooms(bookId, [nodeId]);
    return { ...me, rooms: { ...me.rooms, [nodeId]: room } };
  });

export const putLamps = (id: string, hash: string, lamps: Lamps) =>
  changeMe(id, hash, (me, bookId) => {
    checkRooms(bookId, Object.keys(lamps));
    return { ...me, lamps: lampsIn(me.rooms, { ...me.lamps, ...lamps }) };
  });

/** Hands the person everything of theirs and keeps none of it. The last one out takes the citadel down. */
export const leaveCitadel = (id: string, hash: string): Promise<Things> =>
  change(id, (citadel) => {
    const me = mustBeInside(citadel, hash);
    const people = citadel.people.filter((p) => p !== me);
    return { keep: people.length > 0 ? { ...citadel, people } : null, give: { rooms: me.rooms, lamps: me.lamps } };
  });
