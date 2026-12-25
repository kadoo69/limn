import { districtOf, tallOf, widthOf } from "./districts";

/** Where every book stands on the hill, worked out from the books alone. Row 0 is at the foot. */
export interface Slot { index: number; row: number; x: number; y: number; z: number; wide: number }
export interface Row { y: number; z: number; half: number; rise: number; stair: number }
export interface Plan {
  slots: Slot[]; rows: Row[];
  /** The open book under it: half its width, and half its depth. */
  half: number; deep: number;
  /** How much larger than drawn a small city is shown, so that one book is a place too. */
  size: number;
  /** The highest point of the city. */
  top: number;
}

/** How many stand in each row, from the top of the hill to its foot. The foot has the same number on both sides, so that the gate stands on the fold of the book. */
const WIDE = [[], [1], [2], [1, 2], [1, 1, 2], [1, 2, 2], [1, 1, 2, 2], [1, 2, 4], [1, 3, 4], [1, 2, 2, 4], [1, 2, 3, 4], [1, 3, 3, 4], [1, 2, 2, 3, 4], [1, 2, 3, 3, 4], [1, 2, 3, 4, 4], [1, 2, 2, 3, 3, 4], [1, 2, 3, 3, 3, 4], [1, 2, 3, 3, 4, 4], [1, 2, 3, 4, 4, 4], [1, 2, 2, 3, 3, 4, 4], [1, 2, 3, 3, 3, 4, 4]];
export function rowsOf(n: number, tall: boolean): number[] {
  // Before the first book there is one row of open ground.
  if (n === 0) return [0];
  if (tall) return n % 2 ? [1, ...Array<number>((n - 1) / 2).fill(2)] : n < 3 ? [1, 1].slice(0, n) : [1, 1, ...Array<number>((n - 2) / 2).fill(2)];
  if (n < WIDE.length) return WIDE[n];
  const more = Math.ceil((n - 20) / 4);
  return [...WIDE[n - more * 4], ...Array<number>(more).fill(4)];
}

const STEP = 17;
const LANE = 11;
const GAP = 2.4;

export function arrange(books: { bookId: string; rooms: number[] }[], tall: boolean): Plan {
  const order = books.map((book, index) => ({ index, wide: widthOf(book.bookId, book.rooms), tall: tallOf(book.bookId, book.rooms), mast: districtOf(book.bookId).mast ?? 0 })).sort((a, b) => b.tall - a.tall || a.index - b.index);
  const counts = rowsOf(order.length, tall);
  const down: { items: typeof order; wide: number }[] = [];
  let at = 0;
  for (const count of counts) {
    const items = order.slice(at, at + count);
    at += count;
    // The tallest of a row stands nearest the middle, so the outline falls away to both sides.
    const line: typeof order = [];
    items.forEach((item, i) => ((i + down.length) % 2 ? line.unshift(item) : line.push(item)));
    down.push({ items: line, wide: count ? line.reduce((sum, i) => sum + i.wide, 0) + GAP * (count - 1) : tall ? 28 : 52 });
  }
  const up = down.toReversed();
  const zFront = (up.length * STEP) / 2 - 6;
  const rows: Row[] = [];
  const slots: Slot[] = [];
  let y = 0;
  up.forEach(({ items, wide }, row) => {
    const below = up[row - 1];
    const rise = below ? (tall ? 15.5 : 13.5) + (tall ? 11 : 8.5) * Math.max(...below.items.map((i) => i.tall)) + (tall ? Math.max(...below.items.map((i) => i.mast)) : 0) : 5;
    y += rise;
    const z = zFront - row * STEP;
    // The stair goes up through a lane between two buildings, and changes sides from row to row.
    const alone = row === up.length - 1 && items.length === 1;
    const cut = items.length === 1 ? 1 : items.length % 2 === 0 ? items.length / 2 : row % 2 ? (items.length + 1) / 2 : (items.length - 1) / 2;
    const whole = wide + (alone ? 0 : LANE);
    let x = -whole / 2;
    let stair = 0;
    const placed = items.map((item, i): Slot => {
      if (i === cut && !alone) { stair = x + LANE / 2 - GAP / 2; x += LANE; }
      const slot = { index: item.index, row, x: x + item.wide / 2, y, z, wide: item.wide };
      x += item.wide + GAP;
      return slot;
    });
    if (!alone && cut === items.length) stair = x + LANE / 2 - GAP / 2;
    // With as many on one side as on the other, the lane lies on the middle line.
    if (!alone && items.length % 2 === 0) { for (const slot of placed) slot.x -= stair; stair = 0; }
    rows.push({ y, z, half: whole / 2 + (tall ? 6 : 9), rise, stair });
    slots.push(...placed);
  });
  // A hill never overhangs.
  for (let i = rows.length - 2; i >= 0; i--) rows[i].half = Math.max(rows[i].half, rows[i + 1].half + (tall ? 1.5 : 9));
  for (const slot of slots) slot.z -= 8 * (slot.x / rows[slot.row].half) ** 2;
  const foot = rows[0]?.half ?? 40;
  const size = Math.min(2, (tall ? 52 : 97) / foot);
  const crown = slots.filter((s) => s.row === rows.length - 1).map((s) => 24 + 38 * tallOf(books[s.index].bookId, books[s.index].rooms));
  return { slots, rows, half: foot * size + (tall ? 9 : 17.7), deep: ((up.length * STEP) / 2) * size + 39, size, top: (y + Math.max(20, ...crown)) * size };
}

/** The edge of the ground of one row, as a point for each angle. grow: how far out from its smallest sheet. */
export function shore({ half, z }: Row, a: number, grow: number, seed: number): [number, number] {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const p = 0.74;
  const wave = Math.sin(a * 5 + seed) * 0.9 + Math.sin(a * 11 + seed * 2.3) * 0.5;
  return [(half + grow + wave) * Math.sign(c) * Math.abs(c) ** p, z - 4 + (12.5 + grow + wave * 0.7) * Math.sign(s) * Math.abs(s) ** p];
}
/** How far towards the reader the ground of a row comes at x. */
export function frontAt(row: Row, x: number, grow = 0, seed = 0): number {
  let best = -Infinity;
  for (let i = 0; i < 60; i++) {
    const [a, b] = [shore(row, (i / 60) * Math.PI, grow, seed), shore(row, ((i + 1) / 60) * Math.PI, grow, seed)];
    if ((a[0] - x) * (b[0] - x) <= 0) { const t = (x - a[0]) / (b[0] - a[0] || 1); best = Math.max(best, a[1] + (b[1] - a[1]) * t); }
  }
  return best === -Infinity ? row.z : best;
}
