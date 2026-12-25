import { arch, box, leaf, ring, type Loop } from "../stage/cut";
import { Model, type Paper } from "./solids";

/** One part of a book: which of its ideas is the first, counted through the whole book, and how many it has. */
export interface Part { first: number; rooms: number }
export type Head = "round" | "pointed" | "flat" | "cusped" | "low";

export const WIN = { w: 2.3, h: 3.5, across: 3.9, up: 5.2 };

/** The shape of a window standing on y. */
export function opening(head: Head, x: number, y: number, w: number, h: number): Loop {
  const [l, r, k] = [x - w / 2, x + w / 2, w / 2];
  if (head === "flat") return box(l, y, r, y + h);
  if (head === "cusped") return arch(x, y, w, h * 1.06);
  if (head === "low") return [[l, y, 1], [r, y, 1], [r, y + h - k * 0.45, 1], [x + k * 0.55, y + h - k * 0.1], [x, y + h], [x - k * 0.55, y + h - k * 0.1], [l, y + h - k * 0.45, 1]];
  if (head === "pointed") return [[l, y, 1], [r, y, 1], [r, y + h * 0.52, 1], [x + k * 0.78, y + h * 0.78], [x, y + h * 1.06, 1], [x - k * 0.78, y + h * 0.78], [l, y + h * 0.52, 1]];
  return [[l, y, 1], [r, y, 1], [r, y + h - k, 1], [x + k * 0.72, y + h - k * 0.3], [x, y + h], [x - k * 0.72, y + h - k * 0.3], [l, y + h - k, 1]];
}

/** A window as large as it is seen from close by: 10.4 across and 10.8 high, whatever its head. */
export const NEAR = { w: 10.4, h: 10.8 };
export function nearWindow(head: Head, x: number, y: number, by = 0): Loop {
  const [l, r, t, w] = [x - NEAR.w / 2 - by, x + NEAR.w / 2 + by, y + NEAR.h + by, NEAR.w + by * 2];
  const bend = (a: number[], c: number[], b: number[], n = 10): Loop => Array.from({ length: n }, (_, i) => { const [u, v] = [1 - (i + 1) / n, (i + 1) / n]; return [u * u * a[0] + 2 * u * v * c[0] + v * v * b[0], u * u * a[1] + 2 * u * v * c[1] + v * v * b[1], 1]; });
  const turn = (cx: number, cy: number, q: number, from: number, to: number, n = 9): Loop => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [cx + Math.cos(a) * q, cy + Math.sin(a) * q, 1]; });
  const flip = (half: Loop): Loop => half.toReversed().map(([px, py]) => [2 * x - px, py, 1]);
  const right: Record<Head, () => Loop> = {
    flat: () => [[r, t, 1]],
    round: () => turn(x, t - w / 2, w / 2, 0, Math.PI / 2, 14),
    low: () => { const all: Loop = [[r, t - w * 0.16, 1], ...bend([r, t - w * 0.16], [x, t + w * 0.16], [l, t - w * 0.16], 20)]; return all.slice(0, 11); },
    pointed: () => [[r, t - w * 0.52, 1], ...bend([r, t - w * 0.52], [r, t - w * 0.16], [x, t])],
    cusped: () => [...turn(r - w * 0.19, t - w * 0.42, w * 0.19, -0.2, 1.62), ...turn(x + w * 0.13, t - w * 0.21, w * 0.17, 0.05, 1.45), [x, t, 1]],
  };
  const half = right[head]();
  const rest = flip(half);
  return [[l, y - by, 1], [r, y - by, 1], ...half, ...(half.at(-1)![0] === x ? rest.slice(1) : rest)];
}

interface Wall {
  x: number; z?: number; y?: number; cols: number; head: Head; paper: Paper; trim: Paper;
  /** Wall below the first window, and above the last one. */
  base?: number; brow?: number;
  /** Depth from front to back, and room left beside the windows. */
  deep?: number; side?: number;
  size?: number;
  /** The wall is at least this tall. */
  tall?: number;
}
export interface Built { x0: number; x1: number; z0: number; z1: number; top: number; x: number; w: number }

/** A house of paper: a front with a window cut for every idea, folded round a body. The windows fill from the ground up. */
export function house(m: Model, part: Part, { x, z = 0, y = 0, cols, head, paper, trim, base = 2.4, brow = 1.3, deep = 8, side = 1.5, size = 1, tall = 0 }: Wall): Built {
  const [ww, wh, across, up] = [WIN.w * size, WIN.h * size, WIN.across * size, WIN.up * size];
  const n = part.rooms;
  const rows = Math.max(1, Math.ceil(n / cols));
  const w = (cols - 1) * across + ww + side * 2;
  const top = y + Math.max(tall, base + (rows - 1) * up + wh + brow);
  const [x0, x1, z1, z0] = [x - w / 2, x + w / 2, z + deep / 2, z - deep / 2];
  const holes: Loop[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, n - row * cols);
    const cx = x + ((i % cols) - (inRow - 1) / 2) * across;
    const cy = y + base + row * up;
    holes.push(opening(head, cx, cy, ww, wh));
    m.pane(cx, cy + wh / 2, z1 + 0.04, ww + 0.1, wh * 1.08 + 0.1, part.first + i);
    m.box(cx - ww / 2 - 0.35, cx + ww / 2 + 0.35, cy - 0.5, cy, z1, z1 + 0.95, trim);
    // The bars of the window, dark against its light.
    m.box(cx - 0.11, cx + 0.11, cy, cy + wh * 0.98, z1 + 0.1, z1 + 0.28, "umber");
    m.box(cx - ww / 2, cx + ww / 2, cy + wh * 0.5, cy + wh * 0.5 + 0.2, z1 + 0.1, z1 + 0.28, "umber");
  }
  m.box(x0 + 0.05, x1 - 0.05, y, top - 0.05, z0, z1, paper);
  m.card([box(x0, y, x1, top)], z1, paper, holes, 0.55);
  return { x0, x1, z0, z1, top, x, w };
}

/** A line of paler card round a house, under its roof or between its floors. */
export const band = (m: Model, b: Built, y: number, h: number, paper: Paper, out = 0.6) => m.box(b.x0 - out, b.x1 + out, y, y + h, b.z0 - out, b.z1 + 0.45 + out, paper);

/** Teeth along the top of a wall. */
export function teeth(m: Model, b: Built, y: number, paper: Paper, tooth = 1.5) {
  const n = Math.max(3, Math.round(b.w / (tooth * 2)) * 2 + 1);
  const w = (b.w + 1) / n;
  for (let i = 0; i < n; i += 2) m.box(b.x0 - 0.5 + i * w, b.x0 - 0.5 + (i + 1) * w, y, y + 1.6, b.z1 - 0.4, b.z1 + 0.9, paper);
  for (const x of [b.x0 - 0.5, b.x1 - 0.7]) for (let k = 0; k < 2; k++) m.box(x, x + 1.2, y, y + 1.6, b.z0 + k * 3, b.z0 + k * 3 + 1.5, paper);
}

export function flue(m: Model, x: number, z: number, y: number, h: number, paper: Paper, cap: Paper, pots = 0, w = 2.2) {
  m.box(x - w / 2, x + w / 2, y, y + h, z - 1.1, z + 1.1, paper);
  m.box(x - w / 2 - 0.35, x + w / 2 + 0.35, y + h - 0.7, y + h, z - 1.45, z + 1.45, cap);
  for (let i = 0; i < pots; i++) m.turned(x + (i - (pots - 1) / 2) * (w / pots), z, [[0.42, y + h], [0.34, y + h + 1.5]], 6, "clay");
  m.vent(x, y + h + (pots ? 1.4 : 0), z);
}

/** A folded tower with a paper cone on it. */
export function spire(m: Model, x: number, z: number, r: number, y0: number, y1: number, h: number, paper: Paper, roof: Paper, sides = 8, over = 0.55) {
  m.turned(x, z, [[r, y0], [r, y1]], sides, paper);
  m.turned(x, z, [[r + over, y1 - 0.35], [r + over, y1 + 0.25]], sides, "cream");
  m.turned(x, z, [[r + over, y1 + 0.2], [(r + over) * 0.52, y1 + h * 0.42], [0, y1 + h]], sides, roof);
}

/** The little ball and needle at the very top. */
export function finial(m: Model, x: number, z: number, y: number, s = 1, paper: Paper = "cream") {
  m.turned(x, z, [[0.12 * s, y - 0.6 * s], [0.12 * s, y + 0.3 * s], [0.5 * s, y + 0.8 * s], [0.12 * s, y + 1.3 * s], [0, y + 3 * s]], 6, paper);
}

export const DOME = [[1, 0], [1.1, 0.24], [1.06, 0.5], [0.82, 0.82], [0.44, 1.08], [0.14, 1.26], [0, 1.44]] as const;
export const BOWL = [[1, 0], [0.97, 0.24], [0.85, 0.5], [0.62, 0.74], [0.32, 0.9], [0, 0.96]] as const;
export const OGEE = [[1, 0], [1.05, 0.3], [0.78, 0.75], [0.4, 1.05], [0.2, 1.4], [0.08, 1.9], [0, 2.4]] as const;
export const cap = (m: Model, shape: readonly (readonly [number, number])[], x: number, z: number, y: number, r: number, paper: Paper, sides = 10) => m.turned(x, z, shape.map(([a, b]) => [a * r, y + b * r] as const), sides, paper);

/** A small open pavilion under a dome. */
export function pavilion(m: Model, x: number, z: number, y: number, r: number, paper: Paper, roof: Paper) {
  m.box(x - r, x + r, y, y + 0.5, z - r, z + r, paper);
  for (const [a, b] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) m.box(x + a * r * 0.78 - 0.28, x + a * r * 0.78 + 0.28, y + 0.5, y + r * 1.7, z + b * r * 0.78 - 0.28, z + b * r * 0.78 + 0.28, paper);
  m.box(x - r * 1.25, x + r * 1.25, y + r * 1.7, y + r * 1.7 + 0.45, z - r * 1.25, z + r * 1.25, "cream");
  cap(m, DOME, x, z, y + r * 1.7 + 0.45, r * 0.92, roof);
  finial(m, x, z, y + r * 1.7 + 0.45 + r * 1.3, r * 0.42);
}

/** A row of columns that carries a beam. */
export function columns(m: Model, x0: number, x1: number, z: number, y: number, h: number, count: number, paper: Paper, r = 0.55) {
  for (let i = 0; i < count; i++) {
    const x = x0 + r * 1.5 + ((x1 - x0 - r * 3) * i) / (count - 1);
    m.turned(x, z, [[r * 1.5, y], [r * 1.5, y + 0.4], [r, y + 0.5], [r * 0.86, y + h - 0.7], [r * 1.5, y + h - 0.3], [r * 1.5, y + h]], 7, paper);
  }
}

export function cypress(m: Model, x: number, z: number, h: number, paper: Paper = "umber") {
  m.turned(x, z, [[h * 0.025, 0], [h * 0.03, h * 0.08], [h * 0.105, h * 0.16], [h * 0.12, h * 0.36], [h * 0.085, h * 0.68], [0, h]], 7, paper, m.roll());
}
export function pine(m: Model, x: number, z: number, h: number, paper: Paper = "dark") {
  const turn = m.roll();
  m.turned(x, z, [[h * 0.03, 0], [h * 0.025, h * 0.2]], 5, "umber");
  for (const [at, r, tall] of [[0.12, 0.25, 0.4], [0.34, 0.2, 0.36], [0.56, 0.145, 0.44]] as const) m.turned(x, z, [[0, h * (at + 0.05)], [h * r, h * at], [0, h * (at + tall)]], 7, paper, turn + at);
}
/** A round tree: crowns folded from a few flat sides, one large and two smaller. */
export function tree(m: Model, x: number, z: number, h: number, paper: Paper = "rust", trunk: Paper = "umber") {
  const turn = m.roll();
  const crown = (cx: number, cy: number, cz: number, r: number) => m.turned(x + cx * h, z + cz * h, [[0, h * (cy - r)], [h * r * 0.7, h * (cy - r * 0.72)], [h * r, h * (cy - r * 0.05)], [h * r * 0.78, h * (cy + r * 0.62)], [0, h * (cy + r)]], 8, paper, turn + cx);
  m.turned(x, z, [[h * 0.05, 0], [h * 0.03, h * 0.45]], 5, trunk);
  crown(0, 0.7, 0, 0.3);
  crown(-0.22, 0.53, 0.05, 0.19);
  crown(0.2, 0.56, 0.08, 0.2);
}
export function bush(m: Model, x: number, z: number, r: number, paper: Paper = "umber", y = 0) {
  m.turned(x, z, [[r * 0.9, y], [r * 1.05, y + r * 0.4], [r * 0.72, y + r * 0.92], [0, y + r * 1.2]], 7, paper, m.roll());
}
/** Broad paper leaves in a fan. */
export function reeds(m: Model, x: number, z: number, h: number, paper: Paper) {
  m.at(x, 0, z, () => m.card([-34, -17, 0, 15, 31].map((a, i) => leaf(0, 0, h * (1 - Math.abs(i - 2) * 0.13), h * 0.16, 90 - a)), 0, paper, undefined, 0.4));
}
/** The outline of a cloud with a flat foot: round puffs of different sizes, each one [middle, radius] as shares of its length. */
function puffs(long: number, line: readonly (readonly [number, number])[], flip: number): Loop {
  const top = (x: number) => Math.max(0, ...line.map(([m, r]) => { const d = (x - m * long) / (r * long); return Math.abs(d) < 1 ? r * long * 1.4 * Math.sqrt(1 - d * d) : 0; }));
  const [l, r] = [Math.min(...line.map(([m, q]) => (m - q) * long)), Math.max(...line.map(([m, q]) => (m + q) * long))];
  const n = 84;
  const over = Array.from({ length: n - 1 }, (_, i): Loop[number] => { const x = l + ((r - l) * (i + 1)) / n; return [x * flip, top(x), 1]; });
  // The two ends are round as well.
  const e = long * 0.018;
  return [[(l + e) * flip, 0, 1], ...over, [(r - e) * flip, 0, 1]];
}
/** A cloud of two sheets, the smaller one before the other. */
export function cloud(m: Model, long: number, flip: number) {
  m.card([puffs(long, [[-0.36, 0.07], [-0.23, 0.11], [-0.04, 0.17], [0.16, 0.12], [0.3, 0.08], [0.42, 0.045]], flip)], 0, "sand", undefined, 0.8);
  m.card([puffs(long * 0.62, [[-0.4, 0.06], [-0.24, 0.1], [0, 0.13], [0.22, 0.09], [0.38, 0.05]], flip).map(([x, y, c]) => [x + flip * long * 0.16, y - long * 0.018, c] as Loop[number])], 2.6, "cream", undefined, 0.8);
}
export const disc = (x: number, y: number, r: number): Loop => ring(x, y, r);
/** A paper star with five points. */
export const star = (x: number, y: number, r: number, turn: number): Loop => Array.from({ length: 10 }, (_, i) => { const a = turn + (i / 10) * Math.PI * 2; const k = i % 2 ? r * 0.42 : r; return [x + Math.sin(a) * k, y + Math.cos(a) * k, 1]; });
