import { lightOf } from "@/components/citadel/Building";
import type { RoomView } from "@/components/citadel/Room";
import type { PalaceBook } from "@/lib/citadel/book";
import { at } from "@/lib/citadel/rooms";
import type { Friend, Rooms, SceneCitadel, SceneRoom } from "@/lib/citadel/types";

/** Every room of one book as somebody standing before it sees it: the author's line, the reader's words, and the words of friends that are open to them. */
export function viewsOf({ ideas }: PalaceBook, scene: SceneCitadel, mine: Rooms, friends: Pick<Friend, "name" | "tint" | "rooms">[], tint = 0): RoomView[] {
  return scene.towers.flatMap((tower) => tower.rooms.map((room, floor): RoomView => {
    const idea = at(ideas, room.nodeId);
    const own = at(mine, room.nodeId);
    return {
      nodeId: room.nodeId, title: room.title, part: tower.title, floor, line: idea?.line ?? "", page: idea?.page ?? null, light: lightOf(room),
      mine: own ? { name: "You", tint, ...own } : null,
      friends: friends.flatMap(({ name, tint: theirs, rooms }) => { const room_ = at(rooms, room.nodeId); return own && room_ ? [{ name, tint: theirs, ...room_ }] : []; }),
    };
  }));
}

/** The same place with one room changed. */
export const withRoom = (scene: SceneCitadel, nodeId: string, change: (room: SceneRoom) => SceneRoom): SceneCitadel =>
  ({ ...scene, towers: scene.towers.map((t) => (t.rooms.some((r) => r.nodeId === nodeId) ? { ...t, rooms: t.rooms.map((r) => (r.nodeId === nodeId ? change(r) : r)) } : t)) });

/** Two sentences for the open pages, from two books if there are two. A line the reader has come to is chosen before one they have not. */
export function printFrom(books: { book: PalaceBook; scene: SceneCitadel }[]): string[] {
  const each = books.map(({ book, scene }) => {
    const open = new Set(scene.towers.flatMap((t) => t.rooms.filter((r) => r.open).map((r) => r.nodeId)));
    // A line of a story is only printed once it has been read.
    return book.print.filter((p) => book.plan.kind !== "story" || open.has(p.nodeId)).toSorted((a, b) => Number(open.has(b.nodeId)) - Number(open.has(a.nodeId))).map((p) => p.line);
  }).filter((lines) => lines.length > 0);
  return each.length > 1 ? each.slice(0, 2).map((lines) => lines[0]) : (each[0] ?? []).slice(0, 2);
}

/** A room with nothing in it has no lantern yet, unless a friend's is burning there. */
export const unlit = (scene: SceneCitadel): SceneCitadel =>
  ({ ...scene, towers: scene.towers.map((t) => ({ ...t, rooms: t.rooms.map((r) => (r.object || r.lamps.some((l) => l.lit !== "out") ? r : { ...r, lamps: [] })) })) });
