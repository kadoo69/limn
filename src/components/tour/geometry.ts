export interface Box { left: number; top: number; width: number; height: number }
/** Where the lamplight lies: an ellipse, in pixels of the window. */
export interface Pool { x: number; y: number; rx: number; ry: number }
/** The part of the window that can be used, inside notches and bars. */
export interface Room { left: number; top: number; right: number; bottom: number }
export type Side = "below" | "above" | "right" | "left";

/** How far the light reaches past the control. */
const PAST = 12;
/** An ellipse has to be wider than what it holds. The soft edge does the rest. */
const ROUND = 1.2;
/** No pool is smaller than this, so the drawn light is never made smaller either. */
export const LEAST = 42;
/** From the lit control to the words. */
export const GAP = 34;

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

/** The light on a control. Of one that is larger than the window, only what can be seen is lit. */
export function poolOf(box: Box, room: Room): Pool {
  const [left, right] = [clamp(box.left, room.left - 80, room.right), clamp(box.left + box.width, room.left, room.right + 80)];
  const [top, bottom] = [clamp(box.top, room.top - 80, room.bottom), clamp(box.top + box.height, room.top, room.bottom + 80)];
  return {
    x: (left + right) / 2, y: (top + bottom) / 2,
    rx: Math.max(LEAST, ((right - left) / 2 + PAST) * ROUND), ry: Math.max(LEAST, ((bottom - top) / 2 + PAST) * ROUND),
  };
}

export const between = (a: Pool, b: Pool, p: number): Pool => ({ x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, rx: a.rx + (b.rx - a.rx) * p, ry: a.ry + (b.ry - a.ry) * p });

/** Where the words go: under the control if they fit there, or over it, or beside it. They stay on the side they are on as long as they fit. */
export function placeWords(box: Box, size: { width: number; height: number }, room: Room, now: Side | null = null): { left: number; top: number; side: Side } {
  const pool = poolOf(box, room);
  const [far, near] = [Math.max(pool.ry * 1.12, box.height / 2 + GAP), Math.max(pool.rx * 1.12, box.width / 2 + GAP)];
  // The words share an edge with the control: the left one, or the right one where the control stands at the right.
  const middle = box.left + box.width / 2;
  const along = middle > (room.left + room.right) * 0.6 ? box.left + box.width - size.width : box.left;
  const spots: Record<Side, { left: number; top: number }> = {
    below: { left: along, top: pool.y + far },
    above: { left: along, top: pool.y - far - size.height },
    right: { left: pool.x + near, top: pool.y - size.height / 2 },
    left: { left: pool.x - near - size.width, top: pool.y - size.height / 2 },
  };
  const fits = (side: Side) => {
    const { left, top } = spots[side];
    const across = side === "left" || side === "right";
    return across ? left >= room.left && left + size.width <= room.right : top >= room.top && top + size.height <= room.bottom;
  };
  const side = [...(now ? [now] : []), ...(["below", "above", "right", "left"] as const)].find(fits) ?? "below";
  const { left, top } = spots[side];
  return { left: Math.round(clamp(left, room.left, Math.max(room.left, room.right - size.width))), top: Math.round(clamp(top, room.top, Math.max(room.top, room.bottom - size.height))), side };
}

/** How far down the window the control should stand, or null when it can be shown where it is. */
export function restAt(box: Box, words: number, room: Room): number | null {
  const need = words + GAP + PAST;
  const seen = box.top >= room.top && box.top + box.height <= room.bottom;
  if (seen && (box.top + box.height + need <= room.bottom || box.top - need >= room.top)) return null;
  const free = room.bottom - room.top - box.height - need;
  // A little above the middle, where the eye rests.
  return room.top + PAST + Math.max(0, free * 0.42);
}
