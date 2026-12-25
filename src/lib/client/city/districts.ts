import { box, pen, type Loop } from "../stage/cut";
import { WIN, band, BOWL, cap, columns, cypress, disc, finial, flue, house, OGEE, pavilion, pine, spire, teeth, tree, type Built, type Head, type Part } from "./kit";
import type { Model, Paper } from "./solids";
import { uploadDistrict, uploadTall, uploadWide } from "./uploads";

/** How one book is built. tall runs from 0 to 1: the tallest stand at the top of the hill and the low ones round its foot. */
export interface District {
  /** How high it stands on the hill. */
  tall: number;
  /** A chimney or a steeple that rises above the rest, and would stand before the windows behind it on a narrow hill. */
  mast?: number;
  /** How many parts it was drawn for, when it is more than three. */
  parts?: number;
  wide: number; build: (m: Model, parts: Part[]) => void;
  /** The same building in pieces, for a book so large that the page needs a turn in between. */
  pieces?: (m: Model, parts: Part[]) => (() => void)[];
}

/** A gable with shoulders cut in curves, as on a Dutch street. */
export const curved = (x: number, y: number, w: number, h: number): Loop => {
  const k = w / 2;
  const half = [[1, 0, 1], [1, 0.16, 1], [0.8, 0.22], [0.66, 0.42], [0.6, 0.56, 1], [0.42, 0.6], [0.34, 0.8], [0.2, 0.95]] as const;
  return [...half.map(([a, b, c]) => (c ? [x + a * k, y + b * h, 1] : [x + a * k, y + b * h]) as Loop[number]), [x, y + h], ...half.toReversed().map(([a, b, c]) => (c ? [x - a * k, y + b * h, 1] : [x - a * k, y + b * h]) as Loop[number])];
};
const gableFront = (b: Built, h: number, over = 0): Loop => [[b.x0 - over, b.top, 1], [b.x1 + over, b.top, 1], [b.x, b.top + h, 1]];

/** What the book has more of than its buildings were drawn for stands beside them. */
function more(m: Model, parts: Part[], from: number, x: number, look: { head: Head; paper: Paper; trim: Paper; roof: Paper }) {
  parts.slice(from).filter((p) => p.rooms).forEach((part, i) => {
    const b = house(m, part, { ...look, x: x + i * 9, z: -4, cols: part.rooms > 5 ? 2 : 1 });
    m.hip(b.x0, b.x1, b.z0, b.z1, b.top, 6, look.roof);
  });
}

/** A college on a height: a clock tower with a spire, and halls with steep roofs. */
const james: District = { tall: 1, wide: 54, parts: 4, build(m, p) {
  const look = { head: "pointed" as const, trim: "cream" as const };
  const t = house(m, p[1], { ...look, x: 0, z: -2, cols: 1, paper: "cream", side: 3.1, deep: 8.4, base: 4, brow: 1.6 });
  band(m, t, t.top, 0.8, "straw");
  const c = t.top + 0.8;
  m.box(t.x0 + 0.2, t.x1 - 0.2, c, c + 7.4, t.z0 + 0.2, t.z1 + 0.2, "sand");
  m.card([disc(0, c + 3.7, 2.75)], t.z1 + 0.2, "umber", undefined, 0.5);
  m.card([disc(0, c + 3.7, 2.2)], t.z1 + 0.6, "cream", undefined, 0.4);
  m.card([box(-0.2, c + 3.6, 0.2, c + 5.5), box(-0.1, c + 3.5, 1.5, c + 3.9)], t.z1 + 0.9, "dark", undefined, 0.3);
  m.box(t.x0 - 0.5, t.x1 + 0.5, c + 7.4, c + 8.2, t.z0 - 0.5, t.z1 + 0.9, "cream");
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) spire(m, x * 3.7, -2 + z * 3.8, 0.85, c + 5, c + 10, 5, "sand", "rust", 6, 0.3);
  spire(m, 0, -2, 3, c + 8, c + 12.5, 21, "sand", "rust", 8, 0.9);
  finial(m, 0, -2, c + 33.4, 1.3);
  const l = house(m, p[0], { ...look, x: -11.8, z: -1, cols: 3, paper: "sand", base: 4.2, brow: 1.8, deep: 9 });
  m.gable(l.x0, l.x1, l.z0, l.z1, l.top, 9.5, "umber", "x", "sand");
  for (const x of [l.x0 - 0.3, -11.8 - 1.95, -11.8 + 1.95]) m.box(x - 0.5, x + 0.5, 0, l.top - 1.4, l.z1, l.z1 + 1.9, "straw");
  spire(m, -11.8, -1, 0.8, l.top + 7, l.top + 11.5, 6.5, "cream", "rust", 6, 0.35);
  spire(m, l.x0 - 1.4, 0, 2.3, 0, l.top + 4, 9, "straw", "rust");
  const r = house(m, p[2], { ...look, x: 10.8, z: -3, cols: 3, paper: "sand", base: 6.4, brow: 1.8, deep: 8 });
  m.gable(r.x0, r.x1, r.z0, r.z1, r.top, 8.5, "umber", "x", "sand");
  const f = house(m, p[3], { ...look, x: 20.8, z: 1.6, cols: 2, paper: "cream", deep: 7, side: 1.7 });
  m.gable(f.x0, f.x1, f.z0, f.z1 + 0.5, f.top, 8, "rust", "z", "cream");
  m.card([disc(f.x, f.top + 2.6, 1)], f.z1 + 0.5, "umber", undefined, 0.4);
  spire(m, f.x1 + 1.6, 1.4, 1.7, 0, f.top + 2, 8, "straw", "umber");
  m.box(-6.4, 6.4, 0, 2.2, t.z1, t.z1 + 3.6, "straw");
  more(m, p, 4, 26, { ...look, paper: "sand", roof: "rust" });
} };

/** The temples of Bengal in brick: roofs bent like bamboo, and one tower over them. */
const tagore: District = { tall: 0.84, wide: 40, build(m, p) {
  const look = { head: "cusped" as const, trim: "cream" as const };
  m.box(-8.4, 8.4, 0, 1.6, -7, 7, "straw");
  const c = house(m, p[1], { ...look, x: 0, y: 1.6, cols: 2, paper: "rust", side: 2.3, deep: 10, brow: 1.8 });
  m.bent(c.x0, c.x1, c.z0, c.z1, c.top + 0.6, 3.4, 1.8, "umber", 1.5);
  const y = c.top + 2.6;
  m.box(-3.5, 3.5, y - 2, y + 5.4, -3.5, 3.5, "clay");
  for (const x of [-1.7, 1.7]) m.card([pen("-0.8,0/ 0.8,0/ 0.8,2.3/ 0.5,3.1 0,3.7/ -0.5,3.1 -0.8,2.3/").map(([a, b, k]) => (k ? [a + x, b + y + 1, 1] : [a + x, b + y + 1]) as Loop[number])], 3.5, "umber", undefined, 0.25);
  m.bent(-3.5, 3.5, -3.5, 3.5, y + 5.8, 1.6, 1, "umber", 1.1);
  m.turned(0, 0, [[3.1, y + 6.2], [2.9, y + 8.6], [2.2, y + 11.8], [1.2, y + 14.4], [0, y + 16]], 8, "rust");
  finial(m, 0, 0, y + 16.2, 1.5);
  for (const x of [-1, 1]) {
    m.turned(x * (c.x1 - 0.6), 3, [[1.5, c.top - 0.4], [1.5, c.top + 3], [1.8, c.top + 3.2], [1.1, c.top + 6], [0, c.top + 8.4]], 8, (k) => (k < 1 ? "clay" : "rust"));
    finial(m, x * (c.x1 - 0.6), 3, c.top + 8.6, 0.7);
  }
  for (const [part, x, z] of [[p[0], -13.2, 1.5], [p[2], 13.2, -1.5]] as const) {
    const h = house(m, part, { ...look, x, z, cols: 2, paper: x < 0 ? "clay" : "straw", deep: 8, side: 2 });
    m.bent(h.x0, h.x1, h.z0, h.z1, h.top + 0.9, 5.2, 2.2, "rust", 1.5);
    for (const d of [-2.4, 0, 2.4]) finial(m, x + d, z, h.top + 5.9 - Math.abs(d) * 0.16, 0.65);
  }
  more(m, p, 3, 21, { ...look, paper: "clay", roof: "umber" });
} };

/** A great house of the first Elizabeth's time. */
const bacon: District = { tall: 0.9, wide: 41, build(m, p) {
  const look = { head: "flat" as const, trim: "cream" as const };
  const c = house(m, p[1], { ...look, x: 0, z: 0, cols: 2, paper: "cream", base: 6.6, side: 1.6, deep: 9 });
  m.card([pen("-1.9,0/ 1.9,0/ 1.9,3/ 1.4,4.2 0,5/ -1.4,4.2 -1.9,3/")], c.z1 + 0.35, "umber", undefined, 0.2);
  band(m, c, c.top, 0.7, "straw");
  teeth(m, c, c.top + 0.7, "cream", 0.9);
  for (const x of [-1, 1]) {
    m.turned(x * (c.x1 + 1.3), c.z1 - 1, [[2, 0], [2, c.top + 5]], 8, "sand");
    m.turned(x * (c.x1 + 1.3), c.z1 - 1, [[2.4, c.top + 4.6], [2.4, c.top + 5.3]], 8, "cream");
    for (const y of [5.6, 11.4]) m.turned(x * (c.x1 + 1.3), c.z1 - 1, [[2.25, y], [2.25, y + 0.5]], 8, "cream");
    cap(m, OGEE, x * (c.x1 + 1.3), c.z1 - 1, c.top + 5.2, 2.3, "rust", 8);
    finial(m, x * (c.x1 + 1.3), c.z1 - 1, c.top + 10.7, 0.8);
  }
  for (const [part, s] of [[p[0], -1], [p[2], 1]] as const) {
    const h = house(m, part, { ...look, x: s * 13.6, z: -2, cols: 2, paper: "clay", deep: 9, side: 2.1 });
    band(m, h, h.top, 0.6, "cream", 0.4);
    for (const d of [-1, 1]) {
      const [a, b] = [h.x + d * (h.w / 4) - h.w / 4, h.x + d * (h.w / 4) + h.w / 4];
      m.gable(a, b, h.z0, h.z1 + 0.4, h.top + 0.6, 5.4, "umber", "z", "sand", 0.35);
    }
    for (const d of [-1.4, 0, 1.4]) m.turned(h.x + d + s * 1.5, h.z0 + 1.6, [[0.72, h.top], [0.6, h.top + 10.6], [0.95, h.top + 10.8], [0.8, h.top + 11.8]], 6, "rust");
  }
  more(m, p, 3, 24, { ...look, paper: "sand", roof: "umber" });
} };

/** Rome on the Danube: his column, a round temple and the camp towers. */
const marcus: District = { tall: 0.78, wide: 40, build(m, p) {
  const look = { head: "round" as const, trim: "cream" as const };
  const c = house(m, p[1], { ...look, x: 1, z: 1, cols: 4, paper: "sand", deep: 8, side: 1.6, base: 2.6, brow: 1 });
  band(m, c, c.top, 0.9, "cream");
  m.card([gableFront({ ...c, top: c.top + 0.9 }, 4.2, 0.6)], c.z1 + 0.2, "cream", undefined, 0.7);
  m.gable(c.x0, c.x1, c.z0, c.z1, c.top + 0.9, 4.2, "clay", "z", null, 0.7);
  m.turned(1, -7, [[8.6, 0], [8.6, c.top + 4.4], [9.1, c.top + 4.6], [9.1, c.top + 5.4], [8.2, c.top + 5.4]], 16, "straw");
  cap(m, BOWL, 1, -7, c.top + 5.4, 8.2, "rust", 16);
  m.turned(1, -7, [[1.3, c.top + 12.6], [1.3, c.top + 14.2]], 8, "cream");
  const r = house(m, p[2], { ...look, x: 16, z: 0, cols: 1, paper: "clay", side: 2.4, deep: 7, brow: 1.8 });
  band(m, r, r.top, 0.8, "sand");
  teeth(m, r, r.top + 0.8, "clay", 0.8);
  const l = house(m, p[0], { ...look, x: -13.6, z: 0, cols: 2, paper: "clay", side: 1.8, deep: 7, brow: 1.8 });
  band(m, l, l.top, 0.8, "sand");
  teeth(m, l, l.top + 0.8, "clay", 0.9);
  const [x, z] = [-7.4, -8.5];
  m.box(x - 3, x + 3, 0, 9, z - 3, z + 3, "sand");
  m.turned(x, z, [[2.4, 9], [2.4, 10], [1.75, 10.4], [1.6, 35], [2.5, 35.6], [2.5, 36.6]], 12, "cream");
  for (let i = 0; i < 9; i++) m.turned(x, z, [[1.98, 12 + i * 2.6], [1.98, 12.8 + i * 2.6]], 12, "clay", i * 0.3);
  m.turned(x, z, [[0.8, 36.6], [0.6, 38.4], [0.75, 39.6], [0.3, 40.4], [0.42, 41], [0, 41.6]], 7, "rust");
  more(m, p, 3, 23, { ...look, paper: "sand", roof: "rust" });
} };

/** Philadelphia: brick gables, a rod against lightning on each, and the State House steeple. */
const franklin: District = { tall: 0.8, mast: 6, wide: 38, build(m, p) {
  const look = { head: "low" as const, trim: "cream" as const };
  const c = house(m, p[1], { ...look, x: 1, z: 0, cols: 4, paper: "rust", side: 1.8, deep: 9, base: 3.4 });
  band(m, c, c.top, 0.7, "cream");
  m.gable(c.x0, c.x1, c.z0, c.z1, c.top + 0.7, 5, "dark", "x", "rust");
  let y = c.top + 1;
  m.box(-1.9, 3.9, 0, y + 9, c.z0 - 1, c.z0 + 5, "rust");
  m.box(-2.4, 4.4, y + 9, y + 9.8, c.z0 - 1.5, c.z0 + 5.5, "cream");
  y += 9.8;
  const z = c.z0 + 2;
  m.box(-1.4, 3.4, y, y + 5.4, z - 2.4, z + 2.4, "cream");
  m.card([disc(1, y + 2.8, 1.4)], z + 2.4, "umber", undefined, 0.3);
  m.box(-1.8, 3.8, y + 5.4, y + 6, z - 2.8, z + 2.8, "sand");
  m.turned(1, z, [[2, y + 6], [2, y + 10], [2.4, y + 10.2], [1.3, y + 12.2], [1.1, y + 14.4], [1.4, y + 14.6], [0.6, y + 18], [0, y + 24]], 8, (k) => (k < 1 ? "cream" : k < 3 ? "clay" : k < 4 ? "cream" : "clay"));
  m.turned(1, z, [[0.09, y + 23], [0.05, y + 29]], 4, "umber");
  for (const [part, x, zz] of [[p[0], -13.2, 2], [p[2], 14.8, 0.5]] as const) {
    const h = house(m, part, { ...look, x, z: zz, cols: 2, paper: x < 0 ? "clay" : "rust", side: 1.7, deep: 9 });
    m.gable(h.x0, h.x1, h.z0, h.z1 + 0.4, h.top, 6, "dark", "z", x < 0 ? "clay" : "rust");
    m.card([disc(x, h.top + 1.9, 0.85)], h.z1 + 0.4, "cream", undefined, 0.3);
    for (const d of [-1, 1]) flue(m, x + d * (h.w / 2 - 1.1), h.z0 + 2, h.top, 6.4, "rust", "cream", 0, 1.8);
    m.turned(x, h.z1 - 3, [[0.09, h.top + 5], [0.05, h.top + 11.5]], 4, "umber");
  }
  more(m, p, 3, 23, { ...look, paper: "clay", roof: "dark" });
} };

/** A great house of the north of India: terraces to sleep on, balconies, and pavilions to sit in. */
const premchand: District = { tall: 0.7, wide: 39, parts: 4, build(m, p) {
  const look = { head: "cusped" as const, trim: "cream" as const };
  const f = house(m, p[0], { ...look, x: 0, z: 3, cols: 5, paper: "sand", deep: 7, side: 1.8, base: 2.8, brow: 1.4 });
  band(m, f, f.top, 0.6, "cream");
  const b = house(m, p[1], { ...look, x: 0, z: -2.5, y: f.top, cols: 4, paper: "cream", deep: 5.5, side: 1.6, base: 1.8, brow: 1.4 });
  band(m, b, b.top, 0.6, "clay");
  pavilion(m, 0, -2.5, b.top + 0.6, 3, "sand", "rust");
  for (const x of [-1, 1]) pavilion(m, x * (b.x1 - 1.6), -2.5, b.top + 0.6, 1.7, "sand", "clay");
  for (const [part, s] of [[p[2], -1], [p[3], 1]] as const) {
    const t = house(m, part, { ...look, x: s * (f.x1 + 3.4), z: 0, cols: 1, paper: "clay", deep: 7, side: 2.3, base: 3 });
    band(m, t, t.top, 0.7, "cream", 0.9);
    pavilion(m, t.x, 0, t.top + 0.7, 2.4, "clay", "rust");
    for (let i = 0; i < part.rooms; i++) m.box(t.x - 2, t.x + 2, 2.3 + i * 5.2, 2.9 + i * 5.2, t.z1, t.z1 + 1.8, "cream");
  }
  more(m, p, 4, 24, { ...look, paper: "sand", roof: "rust" });
} };

/** Newington Green, where she kept a school: curved gables, and the school bell. */
const wollstonecraft: District = { tall: 0.62, wide: 36, build(m, p) {
  const look = { head: "round" as const, trim: "cream" as const };
  const c = house(m, p[1], { ...look, x: 0, z: 0, cols: 2, paper: "cream", side: 1.9, deep: 8, base: 3 });
  band(m, c, c.top, 0.7, "sand");
  m.hip(c.x0, c.x1, c.z0, c.z1, c.top + 0.7, 5, "umber", 3);
  m.box(-1.9, 1.9, c.top + 4.6, c.top + 6.2, -1.9, 1.9, "sand");
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) m.box(x * 1.4 - 0.25, x * 1.4 + 0.25, c.top + 6.2, c.top + 10, z * 1.4 - 0.25, z * 1.4 + 0.25, "cream");
  m.turned(0, 0, [[1, c.top + 6.8], [0.8, c.top + 7.6], [0.4, c.top + 8.8], [0, c.top + 9.2]], 8, "red");
  m.box(-2.1, 2.1, c.top + 10, c.top + 10.5, -2.1, 2.1, "cream");
  cap(m, OGEE, 0, 0, c.top + 10.5, 1.9, "rust", 8);
  for (const [part, s] of [[p[0], -1], [p[2], 1]] as const) {
    const h = house(m, part, { ...look, x: s * 11.4, z: s * 1.4, cols: 2, paper: s < 0 ? "rust" : "clay", side: 1.8, deep: 9 });
    m.gable(h.x0 + 0.4, h.x1 - 0.4, h.z0, h.z1 - 0.4, h.top, 5.6, "umber", "z", null, 0);
    m.card([curved(h.x, h.top - 0.1, h.w + 0.8, 8)], h.z1 - 0.1, "cream", undefined, 0.5);
    m.card([curved(h.x, h.top - 0.1, h.w - 0.9, 6.8)], h.z1 + 0.35, s < 0 ? "rust" : "clay", [disc(h.x, h.top + 3.2, 0.9)], 0.4);
  }
  more(m, p, 3, 21, { ...look, paper: "sand", roof: "rust" });
} };

/** A London terrace, with its chimney pots. */
const mill: District = { tall: 0.55, wide: 35, build(m, p) {
  const look = { head: "low" as const, trim: "cream" as const };
  ([[p[0], -11, "straw", 0], [p[1], 0, "cream", 1.8], [p[2], 11, "sand", 0]] as const).forEach(([part, x, paper, up], i) => {
    const h = house(m, part, { ...look, x, z: -up, cols: 2, paper, side: 2, deep: 9, base: 2.6 + up, brow: 1.5 });
    band(m, h, h.top, 0.8, "cream", 0.35);
    const [y, k] = [h.top + 0.8, 1.5];
    const [f, b] = [h.z1 + 0.3, h.z0];
    m.quad([h.x0, y, f], [h.x1, y, f], [h.x1 - 0.2, y + 4.4, f - k], [h.x0 + 0.2, y + 4.4, f - k], "umber");
    m.quad([h.x1, y, f], [h.x1, y, b], [h.x1 - 0.2, y + 4.4, b], [h.x1 - 0.2, y + 4.4, f - k], "umber");
    m.quad([h.x0, y, b], [h.x0, y, f], [h.x0 + 0.2, y + 4.4, f - k], [h.x0 + 0.2, y + 4.4, b], "umber");
    m.quad([h.x0, y + 4.4, f - k], [h.x1, y + 4.4, f - k], [h.x1, y + 4.4, b], [h.x0, y + 4.4, b], "dark");
    for (const d of [-2.3, 2.3]) {
      m.box(x + d - 1, x + d + 1, y + 0.4, y + 3, f - 2, f - 0.1, "cream");
      m.gable(x + d - 1, x + d + 1, f - 2, f - 0.1, y + 3, 1.2, "rust", "z", "cream", 0.25, 0.3);
      m.box(x + d - 0.55, x + d + 0.55, y + 0.8, y + 2.6, f - 0.1, f, "dark");
    }
    if (i !== 1) flue(m, x + (i ? 1 : -1) * 4, h.z0 + 2.6, y, 9.4, "rust", "cream", 3, 3.4); else for (const d of [-1, 1]) flue(m, x + d * 4.4, h.z0 + 2, y, 6, "rust", "cream", 2, 2.4);
  });
  more(m, p, 3, 20, { ...look, paper: "straw", roof: "umber" });
} };

/** A town of workshops: saw-tooth roofs, mills and their chimneys. */
const smith: District = { tall: 0.5, mast: 7, wide: 42, parts: 4, build(m, p) {
  const look = { head: "low" as const, trim: "cream" as const };
  const saw = (b: Built, n: number) => {
    const w = b.w / n;
    for (let i = 0; i < n; i++) {
      const [x, y] = [b.x0 + i * w, b.top];
      m.quad([x, y + 4, b.z1], [x + w, y, b.z1], [x + w, y, b.z0], [x, y + 4, b.z0], "umber");
      m.face([x, y, b.z1 + 0.05], [x + w, y, b.z1 + 0.05], [x, y + 4, b.z1 + 0.05], "clay");
      m.quad([x, y, b.z0], [x, y, b.z1], [x, y + 4, b.z1], [x, y + 4, b.z0], "sand");
    }
  };
  const a = house(m, p[0], { ...look, x: -14, z: 3, cols: 3, paper: "clay", deep: 9, side: 1.7, base: 3 });
  saw(a, 3);
  const d = house(m, p[3] ?? p[0], { ...look, x: 16.2, z: 2.4, cols: 3, paper: "rust", deep: 9, side: 1.7, base: 3 });
  saw(d, 3);
  for (const [part, x, z, paper] of [[p[1], -4, -2.4, "sand"], [p[2], 5, -1.2, "straw"]] as const) {
    const h = house(m, part, { ...look, x, z, cols: 2, paper, deep: 8, side: 1.5, base: 3 });
    band(m, h, h.top, 0.7, "cream", 0.4);
    m.gable(h.x0, h.x1, h.z0, h.z1 + 0.4, h.top + 0.7, 3.6, "umber", "z", paper, 0.6);
  }
  for (const [x, z, h, r] of [[-11, -5, 28, 1.6], [7.7, -5.4, 31, 1.7], [18.6, -5, 21, 1.4]]) {
    m.turned(x, z, [[r * 1.5, 0], [r * 1.35, 6], [r * 0.9, h - 1], [r * 1.3, h - 0.6], [r * 1.3, h + 0.5], [r, h + 0.5]], 10, (k) => (k === 3 || k === 2 ? "cream" : "rust"));
    m.vent(x, h + 0.5, z);
  }
  more(m, p, 4, 24, { ...look, paper: "clay", roof: "umber" });
} };

/** A Roman villa: tiled roofs, a colonnade, a belvedere and cypresses. */
const seneca: District = { tall: 0.42, wide: 40, build(m, p) {
  const look = { head: "round" as const, trim: "straw" as const };
  const l = house(m, p[0], { ...look, x: -10.8, z: 1.4, cols: 4, paper: "cream", deep: 8, side: 1.5 });
  m.hip(l.x0, l.x1, l.z0, l.z1, l.top, 3.6, "rust", 9);
  flue(m, l.x0 + 3.2, l.z0 + 2.4, l.top + 0.6, 4.2, "sand", "cream", 0, 1.7);
  const t = house(m, p[1], { ...look, x: 3.4, z: -3, cols: 2, paper: "sand", deep: 8, side: 1.9, base: 8, brow: 1.5 });
  band(m, t, t.top, 0.5, "cream", 0.3);
  m.hip(t.x0, t.x1, t.z0, t.z1, t.top + 0.6, 3.6, "rust", 2.4, 1.2);
  const r = house(m, p[2], { ...look, x: 14, z: 1, cols: 2, paper: "cream", deep: 8, side: 1.6 });
  m.gable(r.x0, r.x1, r.z0, r.z1 + 2.6, r.top + 0.6, 3.4, "rust", "z", "cream", 0.8);
  columns(m, r.x0, r.x1, r.z1 + 2, 0, r.top + 0.4, 3, "cream", 0.42);
  m.box(r.x0 - 0.5, r.x1 + 0.5, r.top + 0.1, r.top + 0.7, r.z1, r.z1 + 3, "sand");
  columns(m, -2, 8.4, 5, 0, 5.4, 6, "cream", 0.42);
  m.box(-2.4, 8.8, 5.4, 6.2, 4, 6, "sand");
  for (const [x, z, h] of [[-19.6, -1, 15], [-0.6, -5, 19], [9.6, -5, 16], [20, -2, 14]]) cypress(m, x, z, h);
  more(m, p, 3, 24, { ...look, paper: "sand", roof: "rust" });
} };

/** A white wooden house in Concord, with two chimneys and an elm. */
const emerson: District = { tall: 0.34, wide: 33, build(m, p) {
  const look = { head: "flat" as const, trim: "straw" as const };
  const c = house(m, p[1], { ...look, x: 0, z: 0, cols: 2, paper: "cream", side: 1.8, deep: 9, base: 2.6 });
  m.gable(c.x0, c.x1, c.z0, c.z1 + 0.4, c.top, 6.4, "umber", "z", "cream");
  m.card([disc(0, c.top + 2.2, 0.9)], c.z1 + 0.4, "umber", undefined, 0.3);
  const l = house(m, p[0], { ...look, x: -11.2, z: -0.6, cols: 3, paper: "cream", side: 1.4, deep: 8 });
  m.gable(l.x0, l.x1, l.z0, l.z1, l.top, 4.4, "umber", "x", "cream");
  const r = house(m, p[2], { ...look, x: 10, z: -0.6, cols: 2, paper: "sand", side: 1.5, deep: 8, base: 2 });
  m.gable(r.x0, r.x1, r.z0, r.z1, r.top, 4, "umber", "x", "sand");
  flue(m, -6.4, -2, c.top - 2, 9, "rust", "cream", 2); flue(m, 6.2, -2, c.top - 2, 9, "rust", "cream", 2);
  for (let x = -16; x <= 16; x += 1.7) if (Math.abs(x) > 2) m.box(x - 0.28, x + 0.28, 0, 2.5, 7.4, 7.8, "cream");
  for (const x of [-9.2, 9.2]) m.box(x - 7, x + 7, 1.4, 1.8, 7.2, 7.5, "cream");
  tree(m, -17.4, -4, 17, "clay");
  more(m, p, 3, 19, { ...look, paper: "sand", roof: "umber" });
} };

/** Plain houses with wide tiled roofs and verandas, and the spinning wheel. */
const gandhi: District = { tall: 0.3, wide: 38, build(m, p) {
  const look = { head: "flat" as const, trim: "clay" as const };
  for (const [part, x, z, paper] of [[p[1], 1, -4.6, "sand"], [p[0], -10.6, 2, "cream"], [p[2], 11.4, 1, "cream"]] as const) {
    const back = z < 0;
    const h = house(m, part, { ...look, x, z, cols: back ? 2 : 4, paper, side: 1.5, deep: 7, base: back ? 9 : 2.2 });
    m.hip(h.x0, h.x1, h.z0, h.z1 + (back ? 0 : 2.4), h.top + 0.2, 4.6, "clay", back ? 3 : 9, 1.6);
    if (!back) for (let i = 0; i < 5; i++) { const at = h.x + (i - 2) * WIN.across; m.box(at - 0.25, at + 0.25, 0, h.top, h.z1 + 2.6, h.z1 + 3.1, "umber"); }
    m.box(h.x0 - 0.8, h.x1 + 0.8, 0, 0.8, h.z0, h.z1 + 3.6, "straw");
  }
  const spokes = Array.from({ length: 8 }, (_, i): Loop => { const a = (i / 8) * Math.PI * 2; const [c, s] = [Math.cos(a), Math.sin(a)]; return [[c * 0.3 - s * 0.13, 3.4 + s * 0.3 + c * 0.13, 1], [c * 2.5 - s * 0.13, 3.4 + s * 2.5 + c * 0.13, 1], [c * 2.5 + s * 0.13, 3.4 + s * 2.5 - c * 0.13, 1], [c * 0.3 + s * 0.13, 3.4 + s * 0.3 - c * 0.13, 1]]; });
  m.at(0.6, 0, 6.6, () => { m.card([disc(0, 3.4, 2.9)], 0, "rust", [disc(0, 3.4, 2.35)], 0.5); m.card([...spokes, disc(0, 3.4, 0.55), box(-3.4, 0, 3.4, 0.7)], 0.1, "rust", undefined, 0.4); });
  tree(m, 19.6, -5, 18, "rust"); tree(m, -19.4, -5, 14, "umber");
  more(m, p, 3, 23, { ...look, paper: "sand", roof: "clay" });
} };

/** A cabin among pines, by the pond. */
const thoreau: District = { tall: 0.26, wide: 38, build(m, p) {
  const look = { head: "flat" as const, trim: "straw" as const };
  const spots = [[p[0], -9, 0.6, 2, "clay"], [p[1], 0.8, 3, 2, "straw"], [p[2], 11, -0.4, 2, "clay"]] as const;
  spots.forEach(([part, x, z, cols, paper], i) => {
    const h = house(m, part, { ...look, x, z, cols, paper, side: 1.5, deep: 8, base: 2 });
    for (let y = 1.2; y < h.top; y += 1.7) for (const s of [h.x0, h.x1]) m.box(s - 0.35, s + 0.35, y, y + 0.9, h.z1 - 0.2, h.z1 + 1, "rust");
    m.gable(h.x0, h.x1, h.z0, h.z1 + 0.5, h.top, i === 1 ? 6.6 : 5.6, "umber", "z", paper, 1.3);
    if (i !== 1) flue(m, h.x1 - 0.6, h.z0 + 2, h.top - 3, 9.5, "clay", "straw", 0, 2.1);
  });
  for (const [x, z, h] of [[-18.4, -2, 19], [-15.6, -7, 25], [-4.4, -8, 23], [5.8, -8, 27], [16.6, -7, 22], [19.4, 0, 17]]) pine(m, x, z, h, h > 22 ? "umber" : "dark");
  more(m, p, 3, 22, { ...look, paper: "straw", roof: "umber" });
} };

/** Petersburg: tall fronts along a canal, the needle of the Admiralty, and the bridge where they meet. */
const dostoevsky: District = { tall: 0.6, mast: 5, wide: 38, parts: 4, build(m, p) {
  const look = { head: "flat" as const, trim: "cream" as const, base: 5.4, deep: 8 };
  for (const [part, x, z, cols, side, paper, roof] of [[p[0], -14.6, 0.6, 1, 2.2, "straw", "umber"], [p[1], -6.2, 0, 2, 1.7, "sand", "rust"], [p[2], 5, 0, 2, 1.7, "clay", "umber"], [p[3], 14, 0.6, 1, 2.2, "cream", "rust"]] as const) {
    const h = house(m, part, { ...look, x, z, cols, side, paper });
    m.box(h.x0 - 0.15, h.x1 + 0.15, 4, 4.6, h.z0, h.z1 + 0.6, "cream");
    band(m, h, h.top, 0.9, "cream", 0.5);
    m.hip(h.x0, h.x1, h.z0, h.z1, h.top + 0.9, 2.6, roof, h.w * 0.5, 0.2);
    flue(m, h.x0 + 1.8, h.z0 + 2, h.top + 0.8, 4.4, "rust", "cream", 2, 1.8);
  }
  // The Admiralty, a tower of white columns with a needle on it.
  m.box(-3, 3, 0, 20, -9.4, -3.8, "straw");
  m.box(-3.5, 3.5, 20, 20.8, -9.9, -3.3, "cream");
  columns(m, -2.8, 2.8, -4, 20.8, 5.4, 5, "cream", 0.36);
  m.box(-1.8, 1.8, 20.8, 26.2, -8.2, -5, "sand");
  m.box(-3.3, 3.3, 26.2, 27, -9.7, -3.5, "cream");
  cap(m, BOWL, 0, -6.6, 27, 2.5, "umber");
  m.turned(0, -6.6, [[0.8, 29], [0.7, 30.6], [0.36, 34], [0, 45]], 8, "straw");
  // The bridge, and the one who waits on it.
  const arc = (y: number, k: number): Loop => Array.from({ length: 21 }, (_, i) => { const x = -10 + i; return [x, y - k * (x / 10) ** 2, 1]; });
  m.at(0, 0, 7.4, () => {
    m.card([[...arc(4.4, 3.6), [10, 0, 1], [-10, 0, 1]]], 0, "sand", [[[-4.6, 0, 1], ...Array.from({ length: 13 }, (_, i): Loop[number] => { const a = Math.PI - (i / 12) * Math.PI; return [Math.cos(a) * 4.6, Math.sin(a) * 2.9]; }), [4.6, 0, 1]]], 2.4);
    m.card([[...arc(6, 3.6), ...arc(5.6, 3.6).toReversed()]], 1.6, "umber", undefined, 0.3);
    for (let x = -9; x <= 9; x += 1.5) m.box(x - 0.1, x + 0.1, 4.3 - 3.6 * (x / 10) ** 2, 5.8 - 3.6 * (x / 10) ** 2, 1.6, 1.8, "umber");
    for (const x of [-7.6, 7.6]) { m.box(x - 0.16, x + 0.16, 2, 7.6, 0.6, 0.9, "dark"); m.turned(x, 0.75, [[0.35, 7.6], [0.62, 8.6], [0, 9.4]], 6, "straw"); }
    m.turned(1.8, 0.6, [[0.75, 4.2], [0.3, 5.9], [0.42, 6.5], [0, 6.9]], 7, "red");
  });
  more(m, p, 4, 23, { ...look, paper: "sand", roof: "rust" });
} };

/** A country house with a park: one long front, a pediment over its middle, and chimneys in rows. */
const austen: District = { tall: 0.46, wide: 45, parts: 4, build(m, p) {
  const look = { head: "flat" as const, trim: "cream" as const };
  const g = house(m, p[1], { ...look, x: 0, z: 1, cols: 3, paper: "cream", deep: 9, side: 2, base: 2.8, brow: 1.4 });
  band(m, g, g.top, 0.6, "straw", 0.3);
  const f = house(m, p[2], { ...look, x: 0, z: 1, y: g.top, cols: 3, paper: "cream", deep: 9, side: 2, base: 1.8, brow: 1.2 });
  band(m, f, f.top, 0.8, "straw");
  m.hip(f.x0, f.x1, f.z0, f.z1, f.top + 0.8, 4.4, "umber", 7);
  m.card([[[-5.2, f.top + 0.8, 1], [5.2, f.top + 0.8, 1], [0, f.top + 4.2, 1]]], f.z1 + 0.9, "cream", [disc(0, f.top + 2, 0.7)], 0.6);
  columns(m, -5.4, 5.4, f.z1 + 1.1, 0, f.top + 0.2, 4, "cream", 0.44);
  for (const x of [-4.6, 4.6]) flue(m, x, -1.6, f.top + 2, 6, "clay", "cream", 3, 3);
  for (const [part, s, cols, side] of [[p[0], -1, 3, 1.7], [p[3], 1, 4, 0.9]] as const) {
    const w = (cols - 1) * WIN.across + WIN.w + side * 2;
    const h = house(m, part, { ...look, x: s * (f.x1 + w / 2), z: 0, cols, paper: "sand", deep: 8, side, base: 2.8, brow: 1.4 });
    band(m, h, h.top, 0.7, "cream", 0.3);
    m.hip(h.x0, h.x1, h.z0, h.z1, h.top + 0.7, 3.4, "umber", 8, 0.2);
    flue(m, h.x + s * 3, -1.4, h.top + 1.4, 5.4, "clay", "cream", 2);
  }
  tree(m, -20.6, 6, 8, "clay"); tree(m, 21.6, 6, 7, "rust");
  more(m, p, 4, 28, { ...look, paper: "sand", roof: "umber" });
} };

/** A painter's house in London: red brick, a curved gable, and the great north window of the studio. */
const wilde: District = { tall: 0.66, wide: 38, parts: 4, build(m, p) {
  const look = { head: "low" as const, trim: "cream" as const };
  const s = house(m, p[0], { ...look, x: -4.4, z: 0.6, cols: 2, paper: "rust", side: 2.6, deep: 9, base: 2.8, brow: 1.6 });
  band(m, s, s.top, 0.7, "cream", 0.4);
  // The studio is a room of glass under a roof that slopes one way.
  const [y, h] = [s.top + 0.7, 8.4];
  m.box(s.x0, s.x1, y, y + h, s.z0, s.z1 - 1, "rust");
  m.card([box(s.x0 + 1, y + 0.8, s.x1 - 1, y + h - 0.6)], s.z1 - 1, "cream", undefined, 0.4);
  m.card([box(s.x0 + 1.5, y + 1.3, s.x1 - 1.5, y + h - 1.1)], s.z1 - 0.7, "straw", undefined, 0.3);
  for (let i = 1; i < 5; i++) { const x = s.x0 + 1 + ((s.w - 2) * i) / 5; m.box(x - 0.14, x + 0.14, y + 0.8, y + h - 0.6, s.z1 - 0.6, s.z1 - 0.2, "umber"); }
  for (const k of [0.38, 0.68]) m.box(s.x0 + 1, s.x1 - 1, y + h * k, y + h * k + 0.26, s.z1 - 0.6, s.z1 - 0.2, "umber");
  m.quad([s.x0 - 0.6, y + h, s.z1], [s.x1 + 0.6, y + h, s.z1], [s.x1 + 0.6, y + h + 3, s.z0], [s.x0 - 0.6, y + h + 3, s.z0], "umber");
  m.box(s.x0 - 0.6, s.x1 + 0.6, y + h - 0.6, y + h, s.z1 - 1.4, s.z1, "cream");
  flue(m, s.x0 + 1.6, s.z0 + 1.6, y + h, 7.4, "clay", "cream", 3, 3);
  const t = house(m, p[1], { ...look, x: -14.6, z: 1.4, cols: 1, paper: "clay", side: 2, deep: 7, base: 3 });
  band(m, t, t.top, 0.7, "cream", 0.4);
  spire(m, t.x, 1.4, 3, t.top + 0.6, t.top + 3.4, 8.6, "clay", "umber", 8, 0.7);
  finial(m, t.x, 1.4, t.top + 12, 0.8);
  const g = house(m, p[2], { ...look, x: 6, z: 1.6, cols: 2, paper: "clay", side: 1.8, deep: 8, base: 3 });
  m.gable(g.x0 + 0.4, g.x1 - 0.4, g.z0, g.z1 - 0.4, g.top, 6, "umber", "z", null, 0);
  m.card([curved(g.x, g.top - 0.1, g.w + 0.8, 8.4)], g.z1 - 0.1, "cream", undefined, 0.5);
  m.card([curved(g.x, g.top - 0.1, g.w - 0.9, 7.2)], g.z1 + 0.35, "clay", [disc(g.x, g.top + 3.2, 0.9)], 0.4);
  const r = house(m, p[3], { ...look, x: 14.2, z: 0, cols: 1, paper: "rust", side: 2.2, deep: 8, base: 3 });
  band(m, r, r.top, 0.7, "cream", 0.4);
  m.hip(r.x0, r.x1, r.z0, r.z1, r.top + 0.7, 4.6, "umber", 1);
  flue(m, r.x1 - 1.2, r.z0 + 2, r.top + 1, 6.4, "clay", "cream", 2);
  // The laburnum beside the door.
  tree(m, 18.6, 5, 8, "straw");
  more(m, p, 4, 23, { ...look, paper: "clay", roof: "umber" });
} };

/** A mansion like a town hall in Normandy, with a tower on one side, and the dock with its light. */
const fitzgerald: District = { tall: 0.76, wide: 48, parts: 5, build(m, p) {
  const look = { head: "round" as const, trim: "straw" as const };
  const mansard = (b: Built, h: number, ridge: Paper = "umber") => {
    const [y, k] = [b.top + 0.8, 1.7];
    const [l, r, f, d] = [b.x0 - 0.3, b.x1 + 0.3, b.z1 + 0.5, b.z0 - 0.3];
    m.slope([l, y, f], [r, y, f], [r - k, y + h, f - k], [l + k, y + h, f - k], ridge);
    m.quad([r, y, f], [r, y, d], [r - k, y + h, d + k], [r - k, y + h, f - k], ridge);
    m.quad([l, y, d], [l, y, f], [l + k, y + h, f - k], [l + k, y + h, d + k], ridge);
    m.box(l + k - 0.2, r - k + 0.2, y + h, y + h + 0.5, d + k - 0.2, f - k + 0.2, "straw");
  };
  const c = house(m, p[1], { ...look, x: 1, z: 0.6, cols: 1, paper: "cream", side: 3.2, deep: 9.4, base: 4, brow: 1.8 });
  band(m, c, c.top, 0.8, "straw");
  mansard(c, 7.4);
  finial(m, 1 - 2, 0.6, c.top + 9.4, 1); finial(m, 1 + 2, 0.6, c.top + 9.4, 1);
  for (const [part, x, cols] of [[p[0], -8.6, 2], [p[2], 9.4, 2]] as const) {
    const h = house(m, part, { ...look, x, z: 0, cols, paper: "cream", side: 1.7, deep: 8, base: 4, brow: 1.5 });
    band(m, h, h.top, 0.8, "straw", 0.4);
    mansard(h, 4.8);
    m.box(x - 1, x + 1, h.top + 1, h.top + 3.6, h.z1 - 1.4, h.z1 + 0.4, "cream");
    m.gable(x - 1, x + 1, h.z1 - 1.4, h.z1 + 0.4, h.top + 3.6, 1.2, "umber", "z", "cream", 0.25, 0.3);
    flue(m, x + (x < 0 ? 2.6 : -2.6), h.z0 + 2, h.top + 4, 5.4, "sand", "cream", 2);
  }
  // The tower on one side is as high as its windows ask for.
  const t = house(m, p[3], { ...look, x: 18.6, z: 1, cols: 1, paper: "sand", side: 2.2, deep: 6.8, base: 4.4 });
  band(m, t, t.top, 0.8, "cream", 0.6);
  m.turned(t.x, 1, [[4.6, t.top + 0.8], [2.2, t.top + 7], [0, t.top + 15]], 8, "umber");
  finial(m, t.x, 1, t.top + 15, 1);
  if (p[4]) {
    const g = house(m, p[4], { ...look, x: -18.6, z: 1.6, cols: 2, paper: "sand", side: 1.6, deep: 6.6 });
    band(m, g, g.top, 0.7, "cream", 0.5);
    teeth(m, g, g.top + 0.7, "cream", 1.1);
  }
  m.box(-1.2, 3.2, 0, 0.9, 5, 12.4, "umber");
  for (const x of [-1.2, 3.2]) for (const z of [7.6, 12]) m.box(x - 0.24, x + 0.24, 0, 2.2, z, z + 0.5, "dark");
  m.box(2.9, 3.3, 0.9, 5, 12, 12.4, "dark");
  m.turned(3.1, 12.2, [[0.4, 5], [0.72, 5.7], [0.4, 6.4], [0, 6.7]], 8, "red");
  more(m, p, 5, 28, { ...look, paper: "sand", roof: "umber" });
} };

/** Ingolstadt: steep old houses, and one tower with a room at the very top where a light still burns. */
const shelley: District = { tall: 0.93, wide: 38, parts: 4, build(m, p) {
  const look = { head: "pointed" as const, trim: "straw" as const };
  const t = house(m, p[1], { ...look, x: 0, z: -2, cols: 1, paper: "clay", side: 2.7, deep: 8, base: 7, brow: 1.8 });
  band(m, t, t.top, 0.9, "umber", 0.7);
  const y = t.top + 0.9;
  m.box(t.x0 - 0.5, t.x1 + 0.5, y, y + 5.6, t.z0 - 0.4, t.z1 + 0.5, "sand");
  m.card([disc(0, y + 2.9, 1.7)], t.z1 + 0.5, "umber", undefined, 0.4);
  m.card([disc(0, y + 2.9, 1.2)], t.z1 + 0.9, "red", undefined, 0.3);
  m.gable(t.x0 - 0.5, t.x1 + 0.5, t.z0 - 0.4, t.z1 + 0.5, y + 5.6, 11, "umber", "z", "sand", 0.8);
  m.box(-0.14, 0.14, y + 16, y + 25, -2.1, -1.9, "dark");
  m.turned(0, -2, [[0, y + 18.6], [0.7, y + 19.3], [0, y + 20]], 8, "straw");
  flue(m, t.x1 - 0.6, t.z0 + 2, y + 7, 8, "rust", "dark", 1, 1.8);
  for (const [part, x, z, cols, paper, h] of [[p[0], -9.8, 1.4, 2, "sand", 9], [p[2], 8.2, 1.2, 1, "straw", 9.6], [p[3], 15.6, 0, 2, "clay", 8]] as const) {
    const b = house(m, part, { ...look, x, z, cols, paper, side: 1.7, deep: 8, base: 3 });
    // The timbers of the front.
    for (const up of [2.2, b.top - 0.8]) m.box(b.x0, b.x1, up, up + 0.5, b.z1, b.z1 + 0.7, "umber");
    for (const at of [b.x0, b.x1 - 0.5]) m.box(at, at + 0.5, 0, b.top, b.z1, b.z1 + 0.7, "umber");
    m.gable(b.x0, b.x1, b.z0, b.z1 + 0.5, b.top, h, cols === 1 ? "umber" : "rust", "z", paper, 1);
    m.card([disc(x, b.top + 2.6, 0.8)], b.z1 + 0.5, "umber", undefined, 0.4);
  }
  spire(m, -17, 1.4, 2, 0, 13, 9, "clay", "umber", 8, 0.6);
  pine(m, 20.8, -4, 17);
  more(m, p, 4, 24, { ...look, paper: "sand", roof: "umber" });
} };

const DISTRICTS: Record<string, District> = {
  "william-james-habit": james, "bacon-essays": bacon, "tagore-nationalism": tagore, "franklin-autobiography": franklin, "marcus-aurelius-meditations": marcus,
  "premchand-sahitya-ka-uddeshya": premchand, "wollstonecraft-rights-of-woman": wollstonecraft, "mill-on-liberty": mill, "adam-smith-division-of-labour": smith,
  "seneca-shortness-of-life": seneca, "emerson-self-reliance": emerson, "gandhi-hind-swaraj": gandhi, "thoreau-walden": thoreau,
  "dostoevsky-white-nights": dostoevsky, "austen-pride-and-prejudice": austen, "wilde-dorian-gray": wilde, "fitzgerald-great-gatsby": fitzgerald, "shelley-frankenstein": shelley,
};

export const districtOf = (bookId: string): District => DISTRICTS[bookId] ?? uploadDistrict(bookId);

/** The parts as the buildings want them: always four, the ones that are missing with no rooms. */
export function partsOf(rooms: number[]): Part[] {
  let first = 0;
  const parts = rooms.map((n) => { const part = { first, rooms: n }; first += n; return part; });
  while (parts.length < 4) parts.push({ first, rooms: 0 });
  return parts;
}
export function widthOf(bookId: string, rooms: number[]) {
  const known = DISTRICTS[bookId];
  if (!known) return uploadWide(bookId, partsOf(rooms));
  return known.wide + Math.max(0, rooms.length - (known.parts ?? 3)) * 9;
}
/** How high it stands on the hill. */
export const tallOf = (bookId: string, rooms: number[]) => DISTRICTS[bookId]?.tall ?? uploadTall(bookId, partsOf(rooms));
