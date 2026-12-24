/* Things cut out of paper, as outlines. x and foot say where they stand, h or s how large they are. */

const n = (v: number) => v.toFixed(1);

/** The same number every time for the same seed, so a place never changes between two visits. */
export function seeded(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Everything below a line, down to the given depth. */
export function under(from: number, to: number, line: (x: number) => number, floor: number, step = 7): string {
  let d = `M${n(from)} ${n(floor)}`;
  for (let x = from; x <= to + step; x += step) d += `L${n(x)} ${n(line(x))}`;
  return `${d}V${n(floor)}Z`;
}

export const disc = (x: number, y: number, r: number) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
export const box = (x: number, y: number, w: number, h: number) => `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + h)}H${n(x)}Z`;
export const arch = (x: number, y: number, w: number, h: number) => `M${n(x)} ${n(y + h)}V${n(y + w / 2)}A${n(w / 2)} ${n(w / 2)} 0 0 1 ${n(x + w)} ${n(y + w / 2)}V${n(y + h)}Z`;

export const man = (x: number, foot: number, s: number) =>
  `${disc(x, foot - 58 * s, 8 * s)}M${n(x - 15 * s)} ${n(foot)}L${n(x - 13 * s)} ${n(foot - 36 * s)}C${n(x - 12 * s)} ${n(foot - 50 * s)} ${n(x + 12 * s)} ${n(foot - 50 * s)} ${n(x + 13 * s)} ${n(foot - 36 * s)}L${n(x + 15 * s)} ${n(foot)}Z`;

export const cypress = (x: number, foot: number, h: number) =>
  `M${n(x)} ${n(foot)}C${n(x - h * 0.15)} ${n(foot - h * 0.08)} ${n(x - h * 0.115)} ${n(foot - h * 0.62)} ${n(x)} ${n(foot - h)}C${n(x + h * 0.115)} ${n(foot - h * 0.62)} ${n(x + h * 0.15)} ${n(foot - h * 0.08)} ${n(x)} ${n(foot)}Z`;

/** A fir with as many skirts as its height asks for, each hanging a little lower at its tips. */
export function pine(x: number, foot: number, h: number, random: () => number = () => 0.5): string {
  const skirts = h > 260 ? 8 : h > 120 ? 6 : h > 60 ? 4 : 3;
  const base = foot - h * 0.1;
  const top = foot - h;
  let d = box(x - h * 0.018, foot - h * 0.24, h * 0.036, h * 0.24);
  for (let i = 0; i < skirts; i++) {
    const low = base - ((base - top) * i * 0.93) / skirts;
    const high = Math.max(top, low - ((base - top) / skirts) * 2.1);
    const half = h * (0.215 * (1 - i / (skirts + 0.35)) + 0.012);
    const [a, b] = [half * (0.88 + random() * 0.24), half * (0.88 + random() * 0.24)];
    const sag = h * 0.022;
    d += `M${n(x - a)} ${n(low + sag)}Q${n(x - a * 0.34)} ${n(low - (low - high) * 0.28)} ${n(x)} ${n(high)}Q${n(x + b * 0.34)} ${n(low - (low - high) * 0.28)} ${n(x + b)} ${n(low + sag)}Q${n(x + b * 0.5)} ${n(low + sag * 0.7)} ${n(x + b * 0.3)} ${n(low + sag * 1.5)}Q${n(x)} ${n(low + sag * 0.3)} ${n(x - a * 0.34)} ${n(low + sag * 1.5)}Q${n(x - a * 0.52)} ${n(low + sag * 0.6)} ${n(x - a)} ${n(low + sag)}Z`;
  }
  return d;
}

/** A round tree: a trunk that forks, and a crown with many small lobes along its edge. */
export function tree(x: number, foot: number, h: number, random: () => number = () => 0.5): string {
  const c = foot - h * 0.66;
  const [a, b] = [h * 0.31, h * 0.225];
  const lobes = h > 200 ? 15 : 9;
  let d = `M${n(x - a)} ${n(c)}a${n(a)} ${n(b)} 0 1 0 ${n(2 * a)} 0a${n(a)} ${n(b)} 0 1 0 ${n(-2 * a)} 0Z`;
  for (let i = 0; i < lobes; i++) {
    const t = (i / lobes) * Math.PI * 2 + random() * 0.3;
    // Fuller above, flatter below.
    d += disc(x + Math.cos(t) * a, c + Math.sin(t) * b * (Math.sin(t) > 0 ? 0.72 : 1.05), h * (0.075 + random() * 0.045));
  }
  const w = h * 0.026;
  const low = c + b * 0.7;
  return `${d}M${n(x - w * 2)} ${n(foot)}Q${n(x - w)} ${n(foot - h * 0.08)} ${n(x - w)} ${n(foot - h * 0.2)}Q${n(x - w * 1.4)} ${n(foot - h * 0.32)} ${n(x - h * 0.15)} ${n(low)}L${n(x - h * 0.105)} ${n(low)}Q${n(x - w * 0.2)} ${n(foot - h * 0.38)} ${n(x)} ${n(foot - h * 0.36)}Q${n(x + w * 0.4)} ${n(foot - h * 0.4)} ${n(x + h * 0.1)} ${n(low)}L${n(x + h * 0.14)} ${n(low)}Q${n(x + w * 1.4)} ${n(foot - h * 0.32)} ${n(x + w)} ${n(foot - h * 0.2)}Q${n(x + w)} ${n(foot - h * 0.08)} ${n(x + w * 2)} ${n(foot)}Z`;
}

/** A palm, leaning. */
export function palm(x: number, foot: number, h: number, lean = 0.1): string {
  const [hx, hy] = [x + h * lean, foot - h * 0.8];
  const w = h * 0.022;
  let d = `M${n(x - w * 1.5)} ${n(foot)}Q${n(x - w)} ${n(foot - h * 0.45)} ${n(hx - w * 0.6)} ${n(hy)}L${n(hx + w * 0.6)} ${n(hy)}Q${n(x + w * 1.2)} ${n(foot - h * 0.45)} ${n(x + w * 1.5)} ${n(foot)}Z`;
  for (const [ax, ay, dip] of [[-0.34, 0.1, 0.17], [-0.36, -0.08, 0.16], [-0.24, -0.21, 0.1], [0.02, -0.25, 0.08], [0.25, -0.2, 0.1], [0.37, -0.06, 0.16], [0.33, 0.12, 0.17]]) {
    const [tx, ty] = [hx + h * ax, hy + h * ay];
    const [mx, my] = [hx + h * ax * 0.5, hy + h * (ay * 0.5 - dip)];
    d += `M${n(hx)} ${n(hy)}Q${n(mx)} ${n(my)} ${n(tx)} ${n(ty)}Q${n(mx + h * 0.01)} ${n(my + h * 0.085)} ${n(hx)} ${n(hy + h * 0.02)}Z`;
  }
  return d;
}

/** A column with its foot and its head. The second outline is the hollows cut down its side. */
export function column(x: number, foot: number, h: number): [string, string] {
  const w = h * 0.115;
  const [top, t] = [foot - h, h * 0.034];
  const body = box(x - w * 0.82, foot - t, w * 1.64, t) + box(x - w * 0.68, foot - t * 1.9, w * 1.36, t) + `M${n(x - w * 0.5)} ${n(foot - t * 1.8)}L${n(x - w * 0.42)} ${n(top + t * 2)}H${n(x + w * 0.42)}L${n(x + w * 0.5)} ${n(foot - t * 1.8)}Z` + box(x - w * 0.64, top + t, w * 1.28, t * 1.2) + box(x - w * 0.86, top, w * 1.72, t * 1.15);
  return [body, [-0.27, -0.07, 0.13].map((at) => box(x + w * at, top + t * 3.4, w * 0.11, h - t * 6.6)).join("")];
}

/** Leaves of grass or reed, fanned from one foot. */
export function blades(x: number, foot: number, h: number, count: number, random: () => number): string {
  let d = "";
  for (let i = 0; i < count; i++) {
    const share = count > 1 ? i / (count - 1) - 0.5 : 0;
    const tall = h * (0.62 + random() * 0.38) * (1 - Math.abs(share) * 0.5);
    const tip = x + share * h * 0.95 + (random() - 0.5) * h * 0.14;
    const root = x + share * h * 0.2;
    const w = h * 0.026 + 0.7;
    d += `M${n(root - w)} ${n(foot)}Q${n(root + share * h * 0.12 - w * 0.5)} ${n(foot - tall * 0.62)} ${n(tip)} ${n(foot - tall)}Q${n(root + share * h * 0.12 + w)} ${n(foot - tall * 0.56)} ${n(root + w)} ${n(foot)}Z`;
  }
  return d;
}

export const bird = (x: number, y: number, s: number) => `M${n(x)} ${n(y)}C${n(x + 6 * s)} ${n(y - 9 * s)} ${n(x + 14 * s)} ${n(y - 8 * s)} ${n(x + 18 * s)} ${n(y - 1 * s)}C${n(x + 23 * s)} ${n(y - 8 * s)} ${n(x + 31 * s)} ${n(y - 9 * s)} ${n(x + 37 * s)} ${n(y - 1 * s)}C${n(x + 29 * s)} ${n(y - 4 * s)} ${n(x + 23 * s)} ${n(y - 1 * s)} ${n(x + 18 * s)} ${n(y + 6 * s)}C${n(x + 13 * s)} ${n(y - 1 * s)} ${n(x + 7 * s)} ${n(y - 4 * s)} ${n(x)} ${n(y)}Z`;

/** A low cloud with a flat foot and three soft heads. */
export function cloud(x: number, y: number, w: number): string {
  const half = w * 0.048;
  const foot = `M${n(x + w)} ${n(y - half * 2)}h${n(-w)}a${n(half)} ${n(half)} 0 0 0 0 ${n(half * 2)}h${n(w)}a${n(half)} ${n(half)} 0 0 0 0 ${n(-half * 2)}Z`;
  return foot + disc(x + w * 0.27, y - w * 0.07, w * 0.07) + disc(x + w * 0.48, y - w * 0.098, w * 0.098) + disc(x + w * 0.69, y - w * 0.062, w * 0.062);
}

/** A wall with teeth along its top. */
export const wall = (y: number, from: number, to: number, tooth: number, floor: number) =>
  `M${n(from)} ${n(floor)}V${n(y)}${Array.from({ length: Math.ceil((to - from) / (tooth * 2)) }, () => `v${-tooth}h${tooth}v${tooth}h${tooth}`).join("")}V${n(floor)}Z`;

/** A house: its walls, its roof, and one window. */
export function house(x: number, foot: number, w: number): { walls: string; roof: string; window: string } {
  const h = w * 0.62;
  return { walls: box(x, foot - h, w, h), roof: `M${n(x - w * 0.13)} ${n(foot - h + 2)}L${n(x + w / 2)} ${n(foot - h - w * 0.5)}L${n(x + w * 1.13)} ${n(foot - h + 2)}Z`, window: box(x + w * 0.58, foot - h * 0.72, w * 0.2, w * 0.22) };
}

/** A chimney of brick, a little narrower at the top. */
export const chimney = (x: number, foot: number, h: number, w: number) =>
  `M${n(x - w / 2)} ${n(foot)}L${n(x - w * 0.36)} ${n(foot - h)}H${n(x + w * 0.36)}L${n(x + w / 2)} ${n(foot)}Z${box(x - w * 0.48, foot - h - w * 0.2, w * 0.96, w * 0.28)}`;

/** Smoke that leans away with the wind. */
export const smoke = (x: number, y: number, s: number) => [[0, 0, 7], [9, -12, 10], [24, -24, 13], [45, -34, 16], [70, -41, 14], [92, -45, 10]].map(([dx, dy, r]) => disc(x + dx * s, y + dy * s, r * s)).join("");

/** A curtain hung from above the window and gathered to one side. side: -1 hangs on the left, 1 on the right. */
export function curtain(edge: number, top: number, foot: number, w: number, side: 1 | -1): [string, string] {
  const at = (share: number) => n(edge - side * w * share);
  const y = (share: number) => n(top + (foot - top) * share);
  const cloth = `M${at(-0.4)} ${n(top)}H${at(1)}C${at(0.98)} ${y(0.2)} ${at(0.9)} ${y(0.4)} ${at(0.42)} ${y(0.58)}C${at(0.6)} ${y(0.68)} ${at(0.72)} ${y(0.86)} ${at(0.74)} ${n(foot)}H${at(-0.4)}Z`;
  const folds = [0.2, 0.46, 0.72].map((s) => `M${at(s)} ${n(top)}C${at(s * 0.98)} ${y(0.24)} ${at(s * 0.8)} ${y(0.42)} ${at(s * 0.36 + 0.06)} ${y(0.57)}C${at(s * 0.72)} ${y(0.42)} ${at(s + 0.05)} ${y(0.24)} ${at(s + 0.07)} ${n(top)}Z`).join("");
  return [cloth, folds];
}

/** The part of a hill's rise that belongs to the sides of the window. 0 over the book, 1 at the edge. */
export function edge(l: number, r: number): (x: number) => number {
  const [middle, half] = [(l + r) / 2, (r - l) / 2];
  return (x) => {
    const t = Math.max(0, Math.min(1, (Math.abs(x - middle) / half - 0.6) / 0.4));
    return t * t * (3 - 2 * t);
  };
}
