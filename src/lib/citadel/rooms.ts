import { isDue, lightOf, recall } from "./lamps";
import { MAX_NAME, MAX_WORDS, MIN_WORDS, OBJECT_ID, type Friend, type Mine, type Plan, type Room, type Rooms, type SceneCitadel, type Step } from "./types";

/** Every room in the order the walk passes them: tower by tower, from the ground up. */
export const nodeIdsOf = (plan: Plan): string[] => plan.towers.flatMap((t) => t.rooms.map((r) => r.nodeId));

/** Reads one entry by id. Ideas in an added chapter are named by a model, and "constructor" must not find anything. */
export const at = <T>(record: Record<string, T>, id: string): T | undefined => (Object.hasOwn(record, id) ? record[id] : undefined);

/** Marks that turn the direction of text around. The joiners that Indian scripts need are not among them. */
const TURNS = /[\u{200e}\u{200f}\u{202a}-\u{202e}\u{2066}-\u{2069}]/gu;

/** One plain line of text, with no control characters. Tidying it twice changes nothing. */
export const tidy = (text: string): string => text.replace(TURNS, "").normalize("NFC").replace(/[\s\p{Cc}]+/gu, " ").trim();

/** Letters in any script, so a phone number, an address or a link does not pass for a first name. */
const NAME = /^\p{L}[\p{L}\p{M}\u{200c}\u{200d} '’\-]*$/u;

/** What is wrong with a first name that has been tidied, in words for the reader, or null. */
export function nameProblem(name: string): string | null {
  if (name === "") return "Write your first name.";
  if (name.length > MAX_NAME) return `Keep your first name to ${MAX_NAME} characters or fewer.`;
  return NAME.test(name) ? null : "Use letters only for your first name.";
}

/** What is wrong with a room whose words have been tidied, or null. */
export function roomProblem({ object, words }: Room): string | null {
  if (!OBJECT_ID.test(object)) return "Choose an object for this room.";
  if (words.length < MIN_WORDS) return "Say in a few words why you chose it.";
  return words.length > MAX_WORDS ? `Keep it to ${MAX_WORDS} characters or fewer.` : null;
}

/** A room opens once its line has been read. One that was filled stays open. */
export const isOpen = (mine: Mine, nodeId: string): boolean => mine.passed.includes(nodeId) || at(mine.rooms, nodeId) !== undefined;

/** The citadel with this room filled, or what is wrong, in words for the reader. Filling it again keeps its lamp. */
export function fillRoom(plan: Plan, mine: Mine, nodeId: string, room: Room): Mine | string {
  if (!nodeIdsOf(plan).includes(nodeId)) return "That room is not in this book.";
  if (!isOpen(mine, nodeId)) return "This room opens once you have read its line.";
  const next = { object: room.object, words: tidy(room.words) };
  return roomProblem(next) ?? { ...mine, rooms: { ...mine.rooms, [nodeId]: next } };
}

/** What the reader said in front of one object. A room with nothing in it has nothing to recall. */
export function recallRoom(mine: Mine, nodeId: string, had: boolean, now: Date): Mine {
  if (!at(mine.rooms, nodeId)) return mine;
  return { ...mine, lamps: { ...mine.lamps, [nodeId]: recall(at(mine.lamps, nodeId), had, now) } };
}

/** How many rooms one walk visits at most. */
export const MAX_WALK = 8;

/** The filled rooms for one walk (at most 8): due rooms oldest first, then others in building order, kept in building order as a path. */
export function walkOf(plan: Plan, mine: Mine, now: number): Step[] {
  const filled = nodeIdsOf(plan).flatMap((nodeId, order) => {
    const room = at(mine.rooms, nodeId);
    if (!room) return [];
    const lamp = at(mine.lamps, nodeId);
    return [{ nodeId, object: room.object, due: isDue(lamp, now), dueAt: lamp?.due ?? -Infinity, order }];
  });
  return filled
    .sort((a, b) => Number(b.due) - Number(a.due) || (a.due && a.dueAt !== b.dueAt ? (a.dueAt < b.dueAt ? -1 : 1) : a.order - b.order))
    .slice(0, MAX_WALK)
    .sort((a, b) => a.order - b.order)
    .map(({ nodeId, object, due }) => ({ nodeId, object, due }));
}

/** A friend's rooms that this reader may look into: only the ones they have filled themselves. */
export const roomsOpenTo = (mine: Rooms, friend: Rooms): Rooms =>
  Object.fromEntries(Object.entries(friend).filter(([nodeId]) => at(mine, nodeId) !== undefined));

/** What the drawing shows. Everybody has a lamp in every room, always in the same place. */
export function sceneOf(plan: Plan, mine: Mine, me: number, friends: Friend[], now: number): SceneCitadel {
  const lampsIn = (nodeId: string) => [
    { tint: me, lit: lightOf(at(mine.lamps, nodeId), now) },
    ...friends.map((f) => ({ tint: f.tint, lit: at(f.lamps, nodeId) ?? ("out" as const) })),
  ].sort((a, b) => a.tint - b.tint);
  if (plan.kind === "story") {
    // The names in a story tell what happens, so none is shown before its scene has been read.
    return {
      ...plan,
      towers: plan.towers.map(({ unread, ...tower }) => ({
        ...tower,
        title: unread && !tower.rooms.some((r) => mine.passed.includes(r.nodeId)) ? unread : tower.title,
        rooms: tower.rooms.map(({ nodeId, title }) => {
          const read = mine.passed.includes(nodeId);
          const lamps = lampsIn(nodeId).map((lamp) => (read && lamp.tint === me ? { ...lamp, lit: "bright" as const } : lamp));
          return { nodeId, title: read ? title : "", object: null, lamps, open: read, ...(read && { read: true as const }) };
        }),
      })),
    };
  }
  return {
    ...plan,
    towers: plan.towers.map((tower) => ({
      ...tower,
      rooms: tower.rooms.map((room) => ({
        ...room,
        object: at(mine.rooms, room.nodeId)?.object ?? null,
        lamps: lampsIn(room.nodeId),
        open: isOpen(mine, room.nodeId),
      })),
    })),
  };
}
