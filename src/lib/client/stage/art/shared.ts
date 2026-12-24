import { leaf, mirror, move, pen, ring, size, times, turn, type Loop, type Piece, type Tint } from "../cut";

/** The same numbers every time, so a tree is always the same tree. */
export function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** A sun of stacked rounds of paper, with the light behind the smallest. */
export const sun = (x: number, y: number, r: number): Piece[] => [
  { cut: [ring(x, y, r * 2.5, r * 2.5, 20)], tint: ["haze", "blush", 0.22], over: -3 },
  { cut: [ring(x, y, r * 1.72, r * 1.72, 20)], tint: ["haze", "blush", 0.6], over: -2 },
  { cut: [ring(x, y, r, r, 16)], tint: "glow", over: -1, lit: true },
];

/** A long cloud with a flat foot, wide units across. */
export const cloud = (x: number, y: number, wide: number, tint: Tint): Piece => ({
  cut: [move(pen("-50,0/ -44,5 -36,6 -31,12 -20,14 -12,10 -4,17 8,19 18,13 24,9 33,11 40,5 50,0/").map(([a, b, c]) => (c ? [(a * wide) / 100, (b * wide) / 100, c] : [(a * wide) / 100, (b * wide) / 100]) as Loop[number]), x, y)],
  tint,
});

/** A drooping sprig: a stalk with small leaves in pairs. */
export function sprig(x: number, y: number, long: number, degrees: number, pairs = 5, wide = 2.4): Loop[] {
  const leaves = times(pairs, (i) => {
    const at = long * (0.16 + (i / pairs) * 0.78);
    const reach = long * 0.42 * (1 - i / (pairs * 1.7));
    return [leaf(x + at, y, reach, wide, 42), leaf(x + at, y, reach, wide, -42)];
  }).flat();
  const stalk: Loop = [[x, y + 0.35, 1], [x + long, y + 0.15, 1], [x + long, y - 0.15, 1], [x, y - 0.35, 1]];
  return [stalk, leaf(x + long * 0.94, y, long * 0.3, wide, 0), ...leaves].map((l) => turn(l, degrees, x, y));
}
export const crescent = (x: number, y: number, r: number): Loop => move(pen(`0,${-r} ${r * 0.95},${-r * 0.3} ${r * 0.7},${r * 0.75}/ ${r * 0.42},0 0,${-r * 0.42} ${-r * 0.42},0 ${-r * 0.7},${r * 0.75}/ ${-r * 0.95},${-r * 0.3}`), x, y);

/** Looking the other way, on the same spot. */
export const mirrored = (pieces: Piece[]): Piece[] => pieces.map((p) => ({ ...p, cut: p.cut.map((l) => mirror(l, 50)), holes: p.holes?.map((l) => mirror(l, 50)) }));

/** A child's face from the side, standing on the neck at 0,0 and looking right. */
export const CHILD = pen("4,-3/ 4.8,1 7,2.6 10.4,3 12.4,5.2 11.8,7 13,8.2 12.2,9.4 12.8,10.4 14.8,11.6 13,13.6 13.6,17 12.4,23 3,27.8 -7,24.6 -10.4,17 -8.4,9.6 -4.6,5 -4.6,-3/");

/** A lowered eye: the lid and its lashes. */
export const lid = (x: number, y: number, by = 1): Piece => ({ cut: [size(pen(`${x - 2.2},${y + 0.9}/ ${x},${y - 0.6} ${x + 2.4},${y + 0.5}/ ${x + 0.2},${y - 1.9}`), by, x, y)], tint: "l5", over: 4 });
