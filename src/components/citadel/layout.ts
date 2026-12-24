import type { SceneCitadel } from "@/lib/citadel/types";
import { recipeOf, type Rise } from "./recipes";

/* Every measure of the place, in the units of the drawing. The same book always gives the same place, because a memory needs its place to stay where it was. */
export const WALL = 176;
export const WINDOW = { w: 104, h: 108 };
/** From one sill to the next. */
export const STOREY = 168;
export const ROOF = 150;
const PLINTH = 74;
export const RAISE = 66;
/** The wall between the last window and the roof. */
const BROW = 28;
const SKY = 48;
/** What lies below the feet of the towers: the page, the edge of the book, and the names of the parts. */
export const PAGE = 96;
export const COVER = 36;
const NAMES = 124;

export interface TowerPlace { index: number; x: number; foot: number; eave: number; sills: number[] }
/** A stair inside one tower. The next floor is reached on the right side of the wall, a floor further up on the left. */
export interface Stair { tower: number; low: number; high: number; side: 1 | -1 }
/** A straight run from (x, y) to (toX, toY): of steps between two towers, or of a bridge that passes behind the ones in between. */
export interface Run { x: number; y: number; toX: number; toY: number }
export interface Place {
  w: number; h: number; ground: number;
  /** Outer edges of the wall that goes round the place, and of each terrace a tower stands on. */
  wall: [number, number]; terraces: [number, number][];
  towers: TowerPlace[]; stairs: Stair[]; flights: Run[]; bridges: Run[];
}

const RAISED: Record<Rise, (i: number, n: number) => boolean> = {
  flat: () => false,
  centre: (i, n) => n === 1 || (i > 0 && i < n - 1),
  wings: (i, n) => n > 2 && (i === 0 || i === n - 1),
};

/** The way up between two towers. It turns at each side, and is never steeper than it is wide. */
function climb(sides: [number, number], from: Landing, to: Landing): Run[] {
  const rise = Math.abs(to.y - from.y);
  let runs = Math.max(1, Math.ceil(rise / (sides[1] - sides[0])));
  if ((from.side !== to.side) !== (runs % 2 === 1)) runs += 1;
  const y = (n: number) => from.y + ((to.y - from.y) * n) / runs;
  return Array.from({ length: runs }, (_, i) => {
    const side = (from.side + i) % 2;
    return { x: sides[side], y: y(i), toX: sides[1 - side], toY: y(i + 1) };
  });
}
interface Landing { side: number; y: number }

/** Rooms on the two sides of one gap that are joined, however indirectly, share one stair. */
function groups(pairs: [string, string][]): string[][] {
  let out: Set<string>[] = [];
  for (const [a, b] of pairs) {
    const met = out.filter((g) => g.has(a) || g.has(b));
    out = [...out.filter((g) => !met.includes(g)), new Set([a, b, ...met.flatMap((g) => [...g])])];
  }
  return out.map((g) => [...g]);
}

const known = new Map<string, Place>();
/** Worked out once for each book. Lamps and objects come and go without the place changing. */
export function placeOf(citadel: SceneCitadel): Place {
  const key = JSON.stringify([citadel.bookId, citadel.towers.map((t) => t.rooms.map((r) => r.nodeId)), citadel.joins]);
  const place = known.get(key) ?? workOut(citadel);
  known.set(key, place);
  return place;
}

function workOut({ bookId, towers, joins }: SceneCitadel): Place {
  const n = towers.length;
  const pitch = WALL + (n <= 3 ? 92 : 56);
  const w = Math.max(1000, n * pitch + 72);
  const raised = RAISED[recipeOf(bookId).rise];
  const lift = (i: number) => (raised(i, n) ? RAISE : 0);
  const height = (i: number) => lift(i) + PLINTH + Math.max(0, towers[i].rooms.length - 1) * STOREY + WINDOW.h + BROW + ROOF;
  const ground = SKY + Math.max(0, ...towers.map((_, i) => height(i)));

  const places = towers.map((tower, index): TowerPlace => {
    const foot = ground - lift(index);
    const sills = tower.rooms.map((_, floor) => foot - PLINTH - floor * STOREY);
    return { index, x: w / 2 + (index - (n - 1) / 2) * pitch, foot, sills, eave: (sills.at(-1) ?? foot - PLINTH) - WINDOW.h - BROW };
  });

  const where = new Map(towers.flatMap((tower, t) => tower.rooms.map((room, floor) => [room.nodeId, { t, floor }] as const)));
  const stairs: Stair[] = [];
  const bridges: Run[] = [];
  const across = new Map<number, [string, string][]>();
  for (const { from, to } of joins) {
    const [a, b] = [where.get(from), where.get(to)];
    if (!a || !b || from === to) continue;
    const [left, right] = a.t <= b.t ? [a, b] : [b, a];
    if (left.t === right.t) {
      const [low, high] = [Math.min(a.floor, b.floor), Math.max(a.floor, b.floor)];
      stairs.push({ tower: a.t, low, high, side: high - low === 1 ? 1 : -1 });
    } else if (right.t - left.t === 1) {
      across.set(left.t, [...(across.get(left.t) ?? []), [from, to]]);
    } else {
      bridges.push({ x: places[left.t].x + WALL / 2, y: places[left.t].sills[left.floor], toX: places[right.t].x - WALL / 2, toY: places[right.t].sills[right.floor] });
    }
  }
  const flights = [...across].flatMap(([gap, pairs]) => {
    const sides: [number, number] = [places[gap].x + WALL / 2, places[gap + 1].x - WALL / 2];
    return groups(pairs).flatMap((ids) => {
      const landings = ids.flatMap((id): Landing[] => {
        const at = where.get(id);
        return at ? [{ side: at.t - gap, y: places[at.t].sills[at.floor] }] : [];
      }).sort((p, q) => q.y - p.y);
      return landings.slice(1).flatMap((landing, i) => climb(sides, landings[i], landing));
    });
  });

  const half = WALL / 2 + 26;
  const terraces: [number, number][] = [];
  places.forEach(({ x }, i) => {
    if (!raised(i, n)) return;
    if (i > 0 && raised(i - 1, n)) terraces[terraces.length - 1][1] = x + half;
    else terraces.push([x - half, x + half]);
  });
  return {
    w, h: ground + PAGE + COVER + NAMES, ground,
    wall: n ? [places[0].x - half, places[n - 1].x + half] : [w / 2 - half, w / 2 + half],
    terraces, towers: places, stairs, flights, bridges,
  };
}

/** The middle of a room's window. */
export function windowOf(citadel: SceneCitadel, place: Place, nodeId: string): { x: number; y: number } | null {
  for (const [t, tower] of citadel.towers.entries()) {
    const floor = tower.rooms.findIndex((room) => room.nodeId === nodeId);
    if (floor >= 0) return { x: place.towers[t].x, y: place.towers[t].sills[floor] - WINDOW.h / 2 };
  }
  return null;
}
