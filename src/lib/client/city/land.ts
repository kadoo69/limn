import * as THREE from "three";
import { type Loop } from "../stage/cut";
import { frontAt, shore, type Plan, type Row } from "./arrange";
import { bush, cypress, pine, reeds, spire, tree } from "./kit";
import { Model, type Paper } from "./solids";

/** A wavy sheet lying flat, seen as one line of the hill. */
function sheet(m: Model, row: Row, grow: number, seed: number, y0: number, y1: number, side: Paper, top: Paper) {
  const n = 72;
  const edge = Array.from({ length: n }, (_, i) => shore(row, (i / n) * Math.PI * 2, grow, seed));
  for (let i = 0; i < n; i++) {
    const [[ax, az], [bx, bz]] = [edge[i], edge[(i + 1) % n]];
    m.quad([bx, y0, bz], [ax, y0, az], [ax, y1, az], [bx, y1, bz], side, 1);
  }
  const middle = [0, y1, row.z - 4] as const;
  for (let i = 0; i < n; i++) {
    const [[ax, az], [bx, bz]] = [edge[i], edge[(i + 1) % n]];
    m.face(middle, [bx, y1, bz], [ax, y1, az], top, 1);
  }
}

const HILL: Paper[][] = [["umber", "rust", "clay"], ["rust", "clay", "straw"], ["rust", "clay", "straw"], ["clay", "straw", "sand"]];

/** Where a small light stands on the way up, counted from the ground of its row. The way over the page before the hill is row -1. post: how large its lantern is. A step without one is only lit. */
export interface Step { row: number; x: number; y: number; z: number; post?: number }

/** A paper lantern on a post, one of those that show the way up the road. */
function lantern(m: Model, lit: Step[], row: number, x: number, y: number, z: number, high: number, size: number) {
  m.box(x - 0.2 * size, x + 0.2 * size, y, y + high, z - 0.2 * size, z + 0.2 * size, "umber");
  const [foot, half] = [y + high, 0.62 * size];
  m.box(x - half - 0.12 * size, x + half + 0.12 * size, foot - 0.2 * size, foot + 0.12 * size, z - half - 0.12 * size, z + half + 0.12 * size, "umber");
  m.box(x - half, x + half, foot, foot + 1.55 * size, z - half, z + half, "straw");
  m.turned(x, z, [[half * 1.75, foot + 1.5 * size], [half * 0.5, foot + 2.3 * size], [0, foot + 2.7 * size]], 4, "umber");
  lit.push({ row, x, y: foot + 0.78 * size, z: z + half + 0.04, post: size });
}

/** The ground of one row, with the way up from the row below. */
export function ground(plan: Plan, i: number, lit: Step[] = []): THREE.BufferGeometry {
  const m = new Model();
  const row = plan.rows[i];
  const papers = HILL[Math.min(HILL.length - 1, i)];
  const base = -row.rise;
  // Heights are counted from the ground of this row, which moves up as the book opens.
  const cuts = i === 0 ? 2 : 4;
  for (let k = 0; k < cuts; k++) sheet(m, row, (cuts - 1 - k) * 1.5, i * 3 + k * 1.7, base + (row.rise * k) / cuts, base + (row.rise * (k + 1)) / cuts, papers[Math.min(2, Math.max(0, k - (cuts - 3)))], k === cuts - 1 ? "sand" : papers[Math.min(2, Math.max(0, k - (cuts - 3) + 1))]);

  const below = plan.rows[i - 1];
  const x = below ? below.stair : row.stair;
  const front = frontAt(row, x, (cuts - 1) * 1.5);
  const inner = frontAt(row, x, 0) - 0.8;
  const run = i === 0 ? 7 : 10.5;
  const steps = i === 0 ? 5 : 12;
  for (let k = 0; k < steps; k++) {
    const [y0, y1] = [base, base + (row.rise * (k + 1)) / steps + 0.06];
    const [z1, z0] = [front + run - ((run + front - inner) * k) / steps, inner - 0.4];
    m.box(x - 3.6, x + 3.6, y0, y1, z0, z1, "cream");
    m.box(x - 1.5, x + 1.5, y1 - row.rise / steps - 0.1, y1 + 0.14, z1 - (run + front - inner) / steps - 0.05, z1 + 0.14, "red");
  }
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
    const z = front + run - ((run + front - inner) * (k + 0.2)) / 4;
    m.box(x + s * 4.1 - 0.7, x + s * 4.1 + 0.7, base, base + (row.rise * (k + 1)) / 4 + 1.1, z - (run + front - inner) / 4, z, "sand");
    if (k === 3 || (i && k === 1)) lantern(m, lit, i, x + s * 4.1, base + (row.rise * (k + 1)) / 4 + 1.1, z - 1, 0.7, i ? 0.92 : 0.8);
  }
  for (let k = 0; k < (i ? 5 : 2); k++) { const t = (k + 0.5) / (i ? 5 : 2); lit.push({ row: i, x, y: base + row.rise * t + 0.5, z: front + run - (run + front - inner) * t + 0.9 }); }

  // The street goes on along the edge of this row to the foot of the next stair.
  const next = plan.rows[i + 1];
  if (next) {
    const goal = frontAt(next, row.stair, 4.5) + 10.5;
    if (Math.abs(row.stair - x) > 4) for (const t of [0.2, 0.5, 0.8]) lit.push({ row: i, x: x + (row.stair - x) * t, y: 0.4, z: Math.max(goal + 1.6, inner - 3) });
    street(m, [[x, inner + 0.4], [x, inner - 1.8], [x + (row.stair - x) * 0.3, inner - 2.4], [x + (row.stair - x) * 0.7, Math.max(goal + 1.6, inner - 3)], [row.stair, goal + 1.2], [row.stair, goal - 0.6]], 0.16);
  } else street(m, [[x, inner + 0.4], [x, inner - 1.6], [0, inner - 3], [0, row.z + 3]], 0.16);

  greens(m, plan, i);
  return m.geometry(base, row.rise);
}

/** How far the hill and what grows at its foot come towards the reader. */
export const frontOf = (plan: Plan) => frontAt(plan.rows[0], plan.rows[0].half * 0.5, 1.5) + 3;

/** Hills far away, cut from one sheet. Their colour thins out to nothing at the foot. */
export function range(top: number, turn = 0): THREE.BufferGeometry {
  const n = 160;
  const [pos, col]: number[][] = [[], []];
  const high = (t: number) => top * (0.34 + 0.1 * Math.sin(t * 9 + 0.6 + turn) + 0.05 * Math.sin(t * 23 + 2 + turn * 2) + 0.02 * Math.sin(t * 61) + 0.14 * Math.abs(t - 0.5));
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n];
    const [x0, x1] = [(a - 0.5) * 760, (b - 0.5) * 760];
    for (const [x, y, alpha] of [[x0, -20, 0], [x1, -20, 0], [x1, high(b), 1], [x0, -20, 0], [x1, high(b), 1], [x0, high(a), 1]]) { pos.push(x, y, 0); col.push(1, 1, 1, alpha); }
  }
  const made = new THREE.BufferGeometry();
  made.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  made.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  return made;
}

/** The marker ribbon of the book, laid through the city as its street. */
export function street(m: Model, points: [number, number][], y: number, half = 1.5) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, y, z)), false, "centripetal");
  const n = 28;
  const at = Array.from({ length: n + 1 }, (_, i) => ({ p: curve.getPoint(i / n), t: curve.getTangent(i / n) }));
  for (let i = 0; i < n; i++) {
    const [a, b] = [at[i], at[i + 1]];
    const side = ({ p, t }: (typeof at)[number], s: number) => { const l = Math.hypot(t.x, t.z) || 1; return [p.x + (t.z / l) * half * s, y, p.z - (t.x / l) * half * s] as const; };
    m.quad(side(a, -1), side(a, 1), side(b, 1), side(b, -1), "red", 1);
    m.quad(side(b, -1), side(b, 1), side(a, 1), side(a, -1), "red", 1);
  }
}

/** Gardens at the two ends of a row, where the hill goes down. */
function greens(m: Model, plan: Plan, i: number) {
  const row = plan.rows[i];
  const here = plan.slots.filter((s) => s.row === i);
  const [l, r] = here.length ? [Math.min(...here.map((s) => s.x - s.wide / 2)), Math.max(...here.map((s) => s.x + s.wide / 2))] : [-row.half * 0.62, row.half * 0.62];
  const free = row.half;
  for (const s of [-1, 1]) {
    const from = s < 0 ? -l : r;
    const room = free - from;
    const count = Math.max(1, Math.round(room / 5));
    for (let k = 0; k < count; k++) {
      const x = s * (from + 1.5 + (k + 0.4 * m.roll()) * (room / count) * 0.86);
      const z = row.z - 7 - 6 * (x / free) ** 2 + m.roll() * 7;
      const h = (9 + m.roll() * 7) * Math.max(0.7, Math.min(1, 1.05 / plan.size));
      if ((k + i) % 3 === 0) tree(m, x, z, h * 1.05, i % 2 ? "rust" : "umber", "dark");
      else cypress(m, x, z, h * 1.15, i < 2 ? "dark" : "umber");
      bush(m, x + s * 2, z + 5, 1.3 + m.roll(), "rust");
    }
  }
  // Low bushes along the edge, never on the street.
  for (let k = 0; k < 9; k++) {
    const x = (((k + 0.5) / 9) * 2 - 1) * row.half * 0.86;
    const lane = i ? plan.rows[i - 1].stair : row.stair;
    if (Math.abs(x - lane) < 6.5 || Math.abs(x - row.stair) < 6.5) continue;
    if (m.roll() < 0.35) continue;
    bush(m, x, frontAt(row, x) - 1.3, 0.9 + m.roll() * 0.7, m.roll() > 0.5 ? "umber" : "rust");
  }
}

/** What stands on the page before the hill: the gate, the ribbon down to the edge of the book, and the dark trees nearest the eye. */
export function foreground(plan: Plan, lit: Step[] = []): THREE.BufferGeometry {
  const m = new Model();
  const row = plan.rows[0];
  const x = row.stair;
  const front = frontAt(row, x, 1.5) + 7;
  const edge = plan.deep / plan.size;
  // A small city is shown larger than it is drawn, so what stands before it is drawn smaller.
  const g = Math.max(0.56, Math.min(1, 1.05 / plan.size));
  // A narrow city has windows close to its street, so the gate there is no wider than the stairs behind it.
  const narrow = plan.half < 70;
  const gate = narrow ? g * 0.76 : g;
  const z = front + 1.6 * gate;
  // The gate.
  const arch: Loop = [[-3.2, 0, 1], [3.2, 0, 1], [3.2, 5.4, 1], [2.6, 7.6], [0, 9.2], [-2.6, 7.6], [-3.2, 5.4, 1]];
  m.at(x, 0, z, () => {
    const wall: Loop = [[-6.2, 0, 1], [6.2, 0, 1], [6.2, 11.2, 1], [4, 11.2, 1], [0, 14.4, 1], [-4, 11.2, 1], [-6.2, 11.2, 1]];
    m.card([wall], -0.8, "sand", [arch], 1.7);
    m.card([arch.map(([a, b, c]) => (c ? [a * 1.24, b * 1.09, 1] : [a * 1.24, b * 1.09]) as Loop[number])], 0.7, "cream", [arch], 0.6);
    m.box(-6.6, 6.6, 10.7, 11.4, -1.1, 1.3, "cream");
    for (const s of [-1, 1]) spire(m, s * 7.3, 0, 1.9, 0, 13, 8, "clay", "umber", 8);
  }, 0, gate);
  // The ribbon runs out of the gate, over the edge of the page, and ends in two points.
  street(m, [[x, front + 0.6], [x, z + 4], [x, edge - 3], [x, edge + 0.3]], 0.16, 1.7);
  // Lanterns on both sides show the way in from the edge of the page.
  const [start, end] = [edge - 3.2, z + 4.6 * gate];
  const pairs = start - end > 9 ? 2 : 1;
  for (let k = 0; k < pairs; k++) for (const s of [-1, 1]) lantern(m, lit, -1, x + s * 3.5, 0, start + ((end - start) * (pairs > 1 ? k : 0.4)), 2.7 * g, 1.15 * g);
  // It ends on the cover, however large the city is shown.
  const [e, w, low] = [edge + 0.34, 1.7, -8.2 / Math.sqrt(plan.size)];
  m.quad([x - w, low, e], [x, low + 1.5, e], [x, 0.16, e], [x - w, 0.16, e], "red", 0.92);
  m.quad([x, low + 1.5, e], [x + w, low, e], [x + w, 0.16, e], [x, 0.16, e], "red", 0.92);

  for (const s of [-1, 1]) {
    const far = row.half;
    const at = (share: number, forward: number): [number, number] => [s * far * share, frontAt(row, s * far * Math.min(0.94, share), 3) + forward];
    // A narrow hill fills the screen from side to side, so there the pines stand outside its windows.
    const pines = plan.rows[0].half < 70 && plan.rows.length > 1 && narrow ? [[1.06, -6, 25], [1.0, -1, 17], [0.9, 2, 8]] : [[1.05, -3, 25], [0.98, 1.4, 19], [0.88, 2, 9], [1.13, -8, 18]];
    for (const [share, forward, h] of pines) { const [a, b] = at(share, forward); pine(m, a, b, h * g, "dark"); }
    for (const [share, forward, h] of [[0.74, 1.6, 10], [0.53, 1.4, 8]] as const) { const [a, b] = at(share, forward); tree(m, a, b, h * g, s > 0 ? "rust" : "umber", "dark"); }
    for (const share of [0.92, 0.81, 0.66, 0.45, 0.33]) { const [a, b] = at(share, 1.4); bush(m, a, b, (1.5 + m.roll()) * g, "umber"); }
    for (const share of [0.88, 0.62]) { const [a, b] = at(share, 1.2); reeds(m, a, b, (5 + m.roll() * 2) * g, "dark"); }
  }
  return m.geometry();
}
