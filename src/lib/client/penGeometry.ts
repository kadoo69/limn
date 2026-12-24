export interface Point { x: number; y: number }
export interface Box { left: number; top: number; width: number; height: number }

/** A small seeded generator, so a mark keeps its shape when it is redrawn after a scroll. */
export function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Seconds in the air for a hop of d pixels. */
export const flightSeconds = (d: number) => clamp(d / 900, 0.55, 1.2);
/** Seconds to lay down d pixels of ink. */
export const inkSeconds = (d: number) => clamp(d / 900, 0.2, 6);

/** How high a hop of d pixels rises on its way. */
export const flightLift = (d: number) => Math.min(0.22 * d, 110);

/**
 * The pace of a hand along a line: it presses in, slows where the line turns, and eases off at the
 * end. Returns the share of the line covered for each share of the time.
 */
export function handEase(at: (share: number) => Point): (t: number) => number {
  const steps = 40;
  const points = Array.from({ length: steps + 1 }, (_, i) => at(i / steps));
  const spent = [0];
  for (let i = 1; i <= steps; i++) {
    const [a, b, c] = [points[Math.max(0, i - 2)], points[i - 1], points[i]];
    let turn = Math.abs(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x));
    if (turn > Math.PI) turn = 2 * Math.PI - turn;
    const ends = 1.6 * Math.exp(-i / 3) + 1.4 * Math.exp(-(steps - i) / 3);
    spent.push(spent[i - 1] + 1 + Math.min(1.2, turn * 1.6) + ends);
  }
  const total = spent[steps];
  return (t) => {
    const now = t * total;
    let i = 1;
    while (i < steps && spent[i] < now) i++;
    return clamp((i - 1 + (now - spent[i - 1]) / (spent[i] - spent[i - 1])) / steps, 0, 1);
  };
}

const n = (v: number) => v.toFixed(1);

function throughPoints(points: Point[]): string {
  let d = `M${n(points[0].x)} ${n(points[0].y)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    d += ` C${n(p1.x + (p2.x - p0.x) / 6)} ${n(p1.y + (p2.y - p0.y) / 6)} ${n(p2.x - (p3.x - p1.x) / 6)} ${n(p2.y - (p3.y - p1.y) / 6)} ${n(p2.x)} ${n(p2.y)}`;
  }
  return d;
}

/** One loop and a little more, never quite closing on itself, the way a hand circles a word. */
export function circlePath(box: Box, seed: string): string {
  const random = seeded(seed);
  const rx = box.width / 2 + 9;
  const ry = box.height / 2 + 9;
  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  const start = -2.3 + random() * 0.4;
  const steps = 18;
  const points: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const angle = start + (i / steps) * Math.PI * 2.12;
    const wobble = 0.985 + random() * 0.03 + (i / steps) * 0.035;
    // A superellipse hugs a wide card without cutting its corners.
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const x = Math.sign(cos) * Math.pow(Math.abs(cos), 0.62) * rx * wobble;
    const y = Math.sign(sin) * Math.pow(Math.abs(sin), 0.62) * ry * wobble;
    points.push({ x: cx + x, y: cy + y });
  }
  return throughPoints(points);
}

export function linePath(x1: number, x2: number, y: number, seed: string, slope = 0): string {
  const random = seeded(seed);
  const steps = Math.max(2, Math.round(Math.abs(x2 - x1) / 90));
  const points: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const share = i / steps;
    points.push({ x: x1 + (x2 - x1) * share, y: y + slope * share + (random() - 0.5) * 2.2 });
  }
  return throughPoints(points);
}

/** One vermilion stroke under the words. It never crosses them, because a crossed-out idea reads as a deleted one. */
export function strikePath(box: Box, seed: string): string {
  return linePath(box.left - 3, box.left + box.width + 4, box.top + box.height + 2, seed, -1.5);
}

export function tickPath(box: Box): string {
  const x = box.left + box.width - 12;
  const y = box.top - 4;
  return `M${n(x)} ${n(y)} L${n(x + 6)} ${n(y + 8)} C${n(x + 10)} ${n(y - 2)} ${n(x + 15)} ${n(y - 9)} ${n(x + 23)} ${n(y - 14)}`;
}
