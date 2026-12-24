/** Paper shapes drawn as lists of points, y up. The same drawing is cut in depth for the stage and flat for a page without 3D. */

/** The third number marks a sharp corner. Every other point is passed through smoothly. */
export type Point = [x: number, y: number, corner?: 1];
export type Loop = Point[];

/** Colours of globals.css by name, so the paper follows the page's palette. */
export const TINTS = {
  sheet: "--sheet", tone: "--tone", haze: "--haze", l1: "--level-1", l2: "--level-2", l3: "--level-3", l4: "--level-4", l5: "--level-5",
  wash: "--wash", soak: "--soak", light: "--light", pen: "--pen", glow: "--glow-core", blush: "--glow-mid",
} as const;
export type TintName = keyof typeof TINTS;
/** One colour, or the second one mixed into the first by a share from 0 to 1. */
export type Tint = TintName | readonly [TintName, TintName, number];

export interface Piece {
  cut: Loop[];
  holes?: Loop[];
  tint: Tint;
  /** Sheets of paper in front of the first one. */
  over?: number;
  /** Thin paper with light behind it: a window, the sun, a fire. */
  lit?: boolean;
  /** Pieces that move together, such as an arm. */
  joint?: string;
}

/** "10,20 30,40/" where the slash marks a corner. */
export function pen(points: string): Loop {
  return points.trim().split(/\s+/).map((p) => {
    const [x, y] = p.replace("/", "").split(",").map(Number);
    return p.endsWith("/") ? [x, y, 1] : [x, y];
  });
}

export const box = (x0: number, y0: number, x1: number, y1: number): Loop => [[x0, y0, 1], [x1, y0, 1], [x1, y1, 1], [x0, y1, 1]];

export function ring(x: number, y: number, rx: number, ry = rx, points = 12): Loop {
  return Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2;
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
  });
}

/** A pointed arch with shoulders, standing on y. */
export function arch(x: number, y: number, wide: number, tall: number): Loop {
  const w = wide / 2;
  const spring = y + tall * 0.58;
  return [
    [x - w, y, 1], [x + w, y, 1], [x + w, spring, 1], [x + w * 0.86, spring + tall * 0.17], [x + w * 0.4, spring + tall * 0.31], [x, y + tall, 1],
    [x - w * 0.4, spring + tall * 0.31], [x - w * 0.86, spring + tall * 0.17], [x - w, spring, 1],
  ];
}

/** An onion dome standing on y, with its thin finial. */
export function dome(x: number, y: number, wide: number, tall: number): Loop {
  const w = wide / 2;
  const half: Loop = [
    [w * 0.84, y, 1], [w, y + tall * 0.2], [w * 0.9, y + tall * 0.4], [w * 0.52, y + tall * 0.58], [w * 0.16, y + tall * 0.7], [w * 0.05, y + tall * 0.8],
    [w * 0.1, y + tall * 0.84], [w * 0.03, y + tall * 0.88],
  ];
  const left = [...half].reverse().map(([px, py, c]): Point => (c ? [x - px, py, c] : [x - px, py]));
  return [...half.map(([px, py, c]): Point => (c ? [x + px, py, c] : [x + px, py])), [x, y + tall, 1], ...left];
}

/** A leaf from its stalk to its tip. */
export function leaf(x: number, y: number, long: number, wide: number, degrees: number): Loop {
  return turn([[x, y, 1], [x + long * 0.35, y + wide / 2], [x + long * 0.7, y + wide * 0.34], [x + long, y, 1], [x + long * 0.7, y - wide * 0.34], [x + long * 0.35, y - wide / 2]], degrees, x, y);
}

const each = (loop: Loop, change: (x: number, y: number) => [number, number]): Loop =>
  loop.map(([x, y, corner]) => (corner ? [...change(x, y), corner] : change(x, y)));

export const move = (loop: Loop, dx: number, dy: number) => each(loop, (x, y) => [x + dx, y + dy]);
export const size = (loop: Loop, by: number, x0 = 0, y0 = 0) => each(loop, (x, y) => [x0 + (x - x0) * by, y0 + (y - y0) * by]);
export const mirror = (loop: Loop, about = 0) => each(loop, (x, y) => [2 * about - x, y]);
export function turn(loop: Loop, degrees: number, x0 = 0, y0 = 0): Loop {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return each(loop, (x, y) => [x0 + (x - x0) * c - (y - y0) * s, y0 + (x - x0) * s + (y - y0) * c]);
}
export const times = <T,>(n: number, make: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => make(i));

/** Pieces placed somewhere else, at another size. */
export function place(pieces: Piece[], x: number, y: number, by = 1, flip = false): Piece[] {
  const put = (loop: Loop) => move(size(flip ? mirror(loop) : loop, by), x, y);
  return pieces.map((p) => ({ ...p, cut: p.cut.map(put), holes: p.holes?.map(put) }));
}

/** The two handles of the curve from point i to the next one. */
function handles(loop: Loop, i: number): [number, number, number, number] {
  const at = (n: number) => loop[(n + loop.length) % loop.length];
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const reach = Math.hypot(c[0] - b[0], c[1] - b[1]) / 3;
  const along = (from: Point, to: Point): [number, number] => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    return [((to[0] - from[0]) / length) * reach, ((to[1] - from[1]) / length) * reach];
  };
  const out = b[2] ? along(b, c) : along(a, c);
  const into = c[2] ? along(b, c) : along(b, d);
  return [b[0] + out[0], b[1] + out[1], c[0] - into[0], c[1] - into[1]];
}

/** Every curve of a loop as [handle, handle, end], starting from its first point. */
export function curves(loop: Loop): [number, number, number, number, number, number][] {
  return loop.map((_, i) => {
    const end = loop[(i + 1) % loop.length];
    return [...handles(loop, i), end[0], end[1]];
  });
}

const n = (value: number) => String(Math.round(value * 100) / 100);
export function pathOf(loops: Loop[]): string {
  return loops.map((loop) => `M${n(loop[0][0])} ${n(loop[0][1])}${curves(loop).map((c) => `C${c.map(n).join(" ")}`).join("")}Z`).join("");
}
export const fillOf = (tint: Tint) =>
  typeof tint === "string" ? `var(${TINTS[tint]})` : `color-mix(in srgb, var(${TINTS[tint[1]]}) ${Math.round(tint[2] * 100)}%, var(${TINTS[tint[0]]}))`;
