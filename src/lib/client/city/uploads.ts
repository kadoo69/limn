import { crown, GREEN, markOf } from "./crowns";
import { designOf, pick, type Design, type Style } from "./design";
import type { District } from "./districts";
import { band, bush, house, opening, WIN, type Part } from "./kit";
import type { Quarter } from "./quarters";
import type { Model, Paper } from "./solids";

/* The place of a book somebody added, worked out from its design and from how many parts and ideas it has. */

const [SIDE, BASE, BROW, ROOF] = [1.9, 2.6, 1.3, 4.4];
const MARK = 3.1;
const TALLEST = 56;

interface House { part: Part; index: number; x: number; z: number; cols: number; base: number; wide: number; main: boolean }
interface Rank { houses: House[]; y: number; z: number; from: number; to: number }
interface Lay { ranks: Rank[]; wide: number; /** The top of the highest wall. */ high: number; /** How much smaller than drawn a very long book is shown, so that it does not dwarf the books beside it. */ size: number; mark: { x: number; z: number; y: number; h: number } | null }

/** Houses stand in the order of the parts. When they are too many for one row, the next row stands behind the first and higher. */
function layOf(bookId: string, parts: Part[]): Lay {
  const look = designOf(bookId);
  const { seed } = look;
  const some = parts.filter((p) => p.rooms > 0);
  const houses = some.map((part, index): House => {
    const n = part.rooms;
    const cols = n > 15 ? Math.ceil(n / 5) : n > 8 ? 3 : n > 4 || (n > 1 && (seed + index) % 3 !== 0) ? 2 : 1;
    return { part, index, cols, x: 0, z: index % 2 ? -1.2 : 0.8, base: BASE + pick([0, 1.2, 2.4], seed + index, 5), wide: (cols - 1) * WIN.across + WIN.w + SIDE * 2, main: false };
  });
  const gap = pick([0.6, 1.5, 2.2], seed, 6);
  const total = houses.reduce((sum, h) => sum + h.wide + gap, 0);
  const count = Math.ceil(total / Math.max(50, Math.sqrt(26 * total)));
  const lines: House[][] = [[]];
  let filled = 0;
  for (const h of houses) {
    if (lines.length < count && lines.at(-1)!.length && filled + h.wide / 2 > (total * lines.length) / count) lines.push([]);
    lines.at(-1)!.push(h);
    filled += h.wide + gap;
  }
  // The great roof stands in the highest row, over the part with the most to say.
  const last = lines.at(-1)!;
  const most = last.filter((h) => h.part.rooms === Math.max(...last.map((l) => l.part.rooms)));
  if (most.length) most[Math.floor((most.length - 1) / 2)].main = true;

  const marked = markOf(look) !== undefined;
  let [y, high, wide] = [0, 0, 0];
  let mark: Lay["mark"] = null;
  const ranks = lines.map((line, i): Rank => {
    const alone = marked && i === lines.length - 1;
    const own = line.reduce((sum, h) => sum + h.wide, 0) + gap * Math.max(0, line.length - 1) + (alone ? MARK * 2 + 1.6 : 0);
    const before = alone && pick([true, false], seed, 7);
    let x = -own / 2 + (before ? MARK * 2 + 1.6 : 0);
    for (const h of line) { h.x = x + h.wide / 2; x += h.wide + gap; }
    const top = Math.max(0, ...line.map((h) => h.base + (Math.ceil(h.part.rooms / h.cols) - 1) * WIN.up + WIN.h + BROW));
    const rank = { houses: line, y, z: -i * 7, from: -own / 2, to: own / 2 };
    if (alone) mark = { x: (before ? -1 : 1) * (own / 2 - MARK), z: rank.z - 0.6, y, h: Math.max(17, top + 5) };
    wide = Math.max(wide, own);
    high = y + top;
    y += top + ROOF;
    return rank;
  });
  return { ranks, wide, high, mark, size: Math.min(1, TALLEST / high) };
}

export function uploadWide(bookId: string, parts: Part[]) {
  const { wide, size } = layOf(bookId, parts);
  return (wide + 6) * size;
}

export const uploadDistrict = (bookId: string): District => {
  const look = designOf(bookId);
  const pieces = (m: Model, parts: Part[]) => {
    const lay = layOf(bookId, parts);
    return standing(m, look, lay).map((piece) => () => m.at(0, 0, 0, piece, 0, lay.size));
  };
  return { tall: 0.5 + (look.seed % 5) * 0.03, wide: 0, pieces, build: (m, parts) => pieces(m, parts).forEach((piece) => piece()) };
};

function standing(m: Model, look: Design, { ranks, wide, mark }: Lay): (() => void)[] {
  const terrace = ({ y, z, from, to }: Rank) => () => {
    if (!y) return;
    m.box(from - 1.4, to + 1.4, 0, y - 0.8, z - 4.6, z + 4.6, "clay");
    m.box(from - 2, to + 2, y - 0.8, y, z - 5, z + 5.2, "straw");
    const bays = Math.round((to - from) / 5);
    for (let i = 0; i < bays; i++) m.card([opening("round", from + ((i + 0.5) * (to - from)) / bays, y - 9, 2.9, 6.6)], z + 4.6, "umber", undefined, 0.25);
  };
  const one = (h: House, { y, z }: Rank) => () => {
    const wall: Paper = look.walls[h.index % 3];
    const b = house(m, h.part, { x: h.x, y, z: z + h.z, cols: h.cols, head: look.head, paper: wall, trim: look.trim, base: h.base, brow: BROW, side: SIDE, deep: 8 });
    band(m, { ...b, top: 0 }, y, 1, wall === "clay" || wall === "rust" ? "umber" : "clay", 0.35);
    crown(m, b, Math.min(0.68, Math.max(0.5, h.wide / 17.6)) * (h.main ? 1.12 : 1), h.main, look, wall);
  };
  const round = () => {
    if (mark) markOf(look)?.(m, mark.x, mark.z, mark.y, MARK, mark.h, look);
    const green = GREEN[look.tree];
    green(m, -wide / 2 - 2, -2, 11 + (look.seed % 4));
    if (look.seed % 2) green(m, wide / 2 + 2, -3, 9 + (look.seed % 5));
    bush(m, wide / 2 + 1.6, 2, 1.9);
    bush(m, -wide / 2 - 1.2, 3, 1.4, "rust");
  };
  return [...ranks.toReversed().flatMap((rank) => [terrace(rank), ...rank.houses.map((h) => one(h, rank))]), round];
}

/** How high on the hill it stands: a large book near the top, with nothing behind it that it could hide. */
export function uploadTall(bookId: string, parts: Part[]) {
  const { high, size } = layOf(bookId, parts);
  return Math.max(uploadDistrict(bookId).tall, (high * size - 16) / 38);
}

/** The great roofs that would touch the top of the sky from close by are drawn a little lower there. */
const LOWER: Partial<Record<Style, number>> = { stave: 0.66, eaves: 0.68, garden: 0.78 };

/** The same place from close by. */
export function uploadQuarter(bookId: string): Quarter {
  const look = designOf(bookId);
  const mark = markOf(look);
  return {
    head: look.head, trim: look.trim, walls: [...look.walls], edge: look.edge, green: GREEN[look.tree],
    roof: (m, { index, main }) => crown(m, { x0: -8.8, x1: 8.8, z0: -7, z1: 7, top: 0, x: 0, w: 17.6 }, main ? LOWER[look.style] ?? 1 : 1, main, look, look.walls[index % 3]),
    ...(mark && { behind(m, towers, high) {
      const gaps = towers.slice(1).map((t, i) => (t.x + towers[i].x) / 2);
      const x = gaps.length ? pick(gaps, look.seed, 8) : pick([-15, 15], look.seed, 8);
      mark(m, x * 1.14, -22, 0, 6.6, high + (look.style === "mill" ? 2 : 6), look);
    } }),
  };
}
