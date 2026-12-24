import type { RoomView } from "@/components/citadel/Room";
import { lightOf } from "@/components/citadel/Building";
import { OBJECTS } from "@/components/citadel/objects";
import type { SceneCitadel, SceneRoom } from "@/lib/citadel/types";

/** Just enough of a book to draw it. */
export interface Book {
  id: string; title: string; author: string; edges: { from: string; to: string }[];
  topics: { id: string; title: string; nodeIds: string[] }[];
  nodes: { id: string; title: string; line: string; page: number | null }[];
}
export type Fill = "none" | "half" | "all";

const NAMES = ["You", "Mira", "Leo", "Ana"];
/** Made up for this page only. */
const WORDS = [
  "So that is where the time goes. Not lost, given away in small change.", "It only holds if you keep both ends tied.",
  "My grandmother's kitchen, everyone doing one thing and lunch for thirty.", "You cannot see it move, only that it has moved.",
];
const LIT = ["bright", "bright", "dim", "bright", "out", "bright", "bright"] as const;
const objectAt = (i: number, person: number) => OBJECTS[(i * 5 + person * 7) % OBJECTS.length].id;

export function madeCitadel(book: Book, fill: Fill, people: number, answered: Record<string, boolean> = {}): SceneCitadel {
  let i = -1;
  const total = book.topics.reduce((sum, t) => sum + t.nodeIds.length, 0);
  return {
    bookId: book.id, joins: book.edges,
    towers: book.topics.map((t) => ({
      topicId: t.id, title: t.title,
      rooms: t.nodeIds.map((nodeId): SceneRoom => {
        i += 1;
        const at = i;
        const filled = fill === "all" || (fill === "half" && at < total / 2);
        return {
          nodeId, title: book.nodes.find((n) => n.id === nodeId)?.title ?? nodeId, object: filled ? objectAt(at, 0) : null, open: filled || (fill === "half" && at < total / 2 + 2),
          lamps: filled ? Array.from({ length: people }, (_, tint) => ({ tint, lit: tint === 0 && nodeId in answered ? (answered[nodeId] ? "bright" : "out") : fill === "all" ? "bright" : LIT[(at + tint * 3) % LIT.length] })) : [],
        };
      }),
    })),
  };
}

export function madeRooms(book: Book, scene: SceneCitadel): RoomView[] {
  let i = -1;
  return scene.towers.flatMap((tower) => tower.rooms.map((room, floor): RoomView => {
    i += 1;
    const at = i;
    const node = book.nodes.find((n) => n.id === room.nodeId);
    const person = (tint: number) => ({ name: NAMES[tint], tint, object: objectAt(at, tint), words: WORDS[(at + tint) % WORDS.length] });
    return {
      nodeId: room.nodeId, title: room.title, part: tower.title, floor, line: node?.line ?? "", page: node?.page ?? null, light: lightOf(room),
      mine: room.object ? person(0) : null, friends: room.lamps.filter((l) => l.tint > 0).map((l) => person(l.tint)),
    };
  }));
}
