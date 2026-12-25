import type { Loop } from "../stage/cut";
import type { Design, Style } from "./design";
import { band, BOWL, bush, cap, cypress, disc, DOME, finial, OGEE, pine, spire, tree, type Built } from "./kit";
import type { Model, Paper } from "./solids";

/* The roofs of the books that were added. The city and the view from inside draw them with the same few lines. */

/** main: the one the eye goes to first. k: how high the roof is, 1 seen from close by. */
interface Over { m: Model; b: Built; y: number; k: number; main: boolean; look: Design; wall: Paper }

type V = readonly [number, number, number];
/** A straight piece of wood between two points. */
function beam(m: Model, a: V, b: V, thick: number, paper: Paper) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const long = Math.hypot(...d) || 1;
  const [dx, dy, dz] = d.map((v) => v / long);
  // One side of it always faces the reader.
  const [ux, uy] = Math.hypot(dx, dy) > 1e-3 ? [-dy / Math.hypot(dx, dy), dx / Math.hypot(dx, dy)] : [1, 0];
  const w: V = [uy * dz, -ux * dz, ux * dy - uy * dx];
  const t = thick / 2;
  const at = (p: V, i: number, j: number): V => [p[0] + (ux * i + w[0] * j) * t, p[1] + (uy * i + w[1] * j) * t, p[2] + w[2] * j * t];
  const ring = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
  ring.forEach(([i, j], n) => { const [k, l] = ring[(n + 1) % 4]; m.quad(at(a, i, j), at(b, i, j), at(b, k, l), at(a, k, l), paper); m.quad(at(a, k, l), at(b, k, l), at(b, i, j), at(a, i, j), paper); });
}

const arc = (x: number, y: number, w: number, h: number): Loop => [[x - w, y, 1], ...Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (1 - (i + 1) / 12); return [x + Math.cos(a) * w, y + Math.sin(a) * h] as Loop[number]; }), [x + w, y, 1]];
const rows = (from: number, to: number, count: number) => Array.from({ length: count }, (_, i) => from + ((to - from) * (i + 0.5)) / count);

const CROWNS: Record<Style, (o: Over) => void> = {
  /** An observatory: a great dome with a slit, and a telescope looking out of it. */
  dome({ m, b, y, k, main, look, wall }) {
    const z = (b.z0 + b.z1) / 2;
    const r = Math.min(b.w / 2, (b.z1 - b.z0) / 2 + 0.6) * (main ? 1 : 0.72);
    band(m, b, y, 0.9 * k, wall === "cream" ? "sand" : "cream", 0.6 * k);
    if (!main) { cap(m, BOWL, b.x, z, y + 0.9 * k, r, look.roof, 14); return finial(m, b.x, z, y + 0.9 * k + r * 0.96, k); }
    const foot = y + r * 0.62;
    m.turned(b.x, z, [[r * 0.98, y], [r * 0.98, foot]], 16, "sand");
    m.turned(b.x, z, [[r * 1.1, foot - 0.5 * k], [r * 1.1, foot + 0.3 * k]], 16, "cream");
    const half = Array.from({ length: 8 }, (_, i) => { const a = (i / 7) * (Math.PI / 2); return [Math.cos(a), Math.sin(a) * 1.04] as const; });
    cap(m, half, b.x, z, foot, r, look.roof, 18);
    const [s, out] = [r * 0.15, r * 0.02];
    for (let i = 1; i < 6; i++) {
      const [[r0, h0], [r1, h1]] = [half[i], half[i + 1]];
      m.quad([b.x - s, foot + h0 * r + out, z + r0 * r + out], [b.x + s, foot + h0 * r + out, z + r0 * r + out], [b.x + s, foot + h1 * r + out, z + r1 * r + out], [b.x - s, foot + h1 * r + out, z + r1 * r + out], "dark");
    }
    beam(m, [b.x, foot + r * 0.6, z + r * 0.6], [b.x + r * 0.42, foot + r * 1.12, z + r * 1.3], r * 0.2, "cream");
    beam(m, [b.x + r * 0.36, foot + r * 1.05, z + r * 1.2], [b.x + r * 0.5, foot + r * 1.22, z + r * 1.43], r * 0.28, "clay");
  },

  /** Wide eaves, one over the other. */
  eaves({ m, b, y, k, main, look, wall }) {
    const z = (b.z0 + b.z1) / 2;
    const [w, d] = [b.w / 2, (b.z1 - b.z0) / 2];
    const tiers = main ? 3 : 1;
    let at = y;
    for (let t = 0; t < tiers; t++) {
      const s = 1 - t * 0.25;
      m.hip(b.x - w * s, b.x + w * s, z - d * s, z + d * s, at, 2.9 * k, look.roof, w * s * 1.1, 2.5 * k);
      for (const x of [-1, 1]) finial(m, b.x + x * (w * s + 2 * k), z + d * s + 2 * k, at + 0.2 * k, 0.55 * k);
      const n = w * (s - 0.25);
      m.box(b.x - n, b.x + n, at + 1.4 * k, at + 5.6 * k, z - d * (s - 0.25), z + d * (s - 0.25), wall);
      for (const x of rows(b.x - n, b.x + n, 3)) m.box(x - n * 0.2, x + n * 0.2, at + 3.1 * k, at + 4.9 * k, z + d * (s - 0.25), z + d * (s - 0.25) + 0.2 * k, "umber");
      at += 5.6 * k;
    }
    const s = 1 - tiers * 0.25;
    m.hip(b.x - w * s, b.x + w * s, z - d * s, z + d * s, at, (main ? 5 : 3.6) * k, look.roof, main ? 0 : w * 0.8, 2.3 * k);
    if (main) { m.turned(b.x, z, [[0.5 * k, at + 4.6 * k], [0.25 * k, at + 11 * k]], 6, "cream"); for (const i of [0, 1, 2]) m.turned(b.x, z, [[(1.5 - i * 0.35) * k, at + (6 + i * 1.5) * k], [(1.5 - i * 0.35) * k, at + (6.5 + i * 1.5) * k]], 8, "rust"); }
  },

  /** Low houses under the lighthouse. */
  light({ m, b, y, k, main, look, wall }) {
    if (main) return m.hip(b.x0, b.x1, b.z0, b.z1, y, 6.6 * k, look.roof, b.w * 0.45, 1.5 * k);
    m.gable(b.x0, b.x1, b.z0, b.z1, y, 6.4 * k, look.roof, "x", wall, k);
    m.box(b.x - 1.9 * k, b.x + 1.9 * k, y, y + 3.4 * k, b.z1 - 5 * k, b.z1 - 0.4 * k, "cream");
    m.box(b.x - 0.9 * k, b.x + 0.9 * k, y + 0.9 * k, y + 2.8 * k, b.z1 - 0.4 * k, b.z1 - 0.2 * k, "dark");
    m.gable(b.x - 1.9 * k, b.x + 1.9 * k, b.z1 - 5 * k, b.z1 - 0.4 * k, y + 3.4 * k, 1.9 * k, look.roof, "z", "cream", 0.5 * k, 0.35 * k);
  },

  /** Steep thatch beside the mill. */
  mill({ m, b, y, k, main, wall }) {
    m.gable(b.x0, b.x1, b.z0, b.z1 + 0.3, y, (main ? 10.5 : 8.6) * k, main ? "umber" : "clay", "z", wall, 1.7 * k, 1.1 * k);
    m.card([disc(b.x, y + 3.2 * k, 1.1 * k)], b.z1 + 0.3, "umber", undefined, 0.3);
    for (const s of [-1, 1]) beam(m, [b.x, y + (main ? 10 : 8.1) * k, b.z1 + 1.8 * k], [b.x + s * 2.2 * k, y + (main ? 13.2 : 11.1) * k, b.z1 + 1.8 * k], 0.6 * k, "cream");
  },

  /** Terraces that grow smaller, with something green on each. */
  garden({ m, b, y, k, main, wall }) {
    const z = (b.z0 + b.z1) / 2;
    const [w, d] = [b.w / 2, (b.z1 - b.z0) / 2];
    let at = y;
    for (let t = 0; t <= (main ? 3 : 1); t++) {
      const s = 1 - t * 0.23;
      if (t) m.box(b.x - w * s, b.x + w * s, at, at + 4.2 * k, z - d * s, z + d * s, t % 2 ? "straw" : wall);
      if (t) { for (const x of rows(b.x - w * s, b.x + w * s, 4 - Math.min(2, t))) m.card([arc(x, at + 0.4 * k, 1.1 * k, 2.6 * k)], z + d * s, "umber", undefined, 0.25); at += 4.2 * k; }
      m.box(b.x - w * s - 0.6 * k, b.x + w * s + 0.6 * k, at, at + 0.9 * k, z - d * s - 0.6 * k, z + d * s + 0.6 * k, "cream");
      at += 0.9 * k;
      for (const x of [-0.94, -0.7, 0.7, 0.94]) bush(m, b.x + x * w * s, z + d * s - 0.2 * k, (1 + 0.4 * m.roll()) * k, x * x > 0.6 ? "umber" : "rust", at - 0.4 * k);
      if (t === (main ? 3 : 1)) return main ? m.at(0, at, 0, () => tree(m, b.x, z, 9.5 * k, "rust")) : m.at(0, at, 0, () => { for (const x of [-0.4, 0.4]) cypress(m, b.x + x * w * s, z, 6.4 * k); });
    }
  },

  /** A hall with a round roof of glass and ribs. */
  vault({ m, b, y, k, main, look, wall }) {
    const [w, h, n] = [b.w / 2 + 0.5 * k, (main ? 9.4 : 6.6) * k, 12];
    band(m, b, y, 0.9 * k, wall === "cream" ? "sand" : "cream", 0.7 * k);
    const at = y + 0.9 * k;
    const p = (i: number) => { const a = (i / n) * Math.PI; return [b.x + Math.cos(a) * w, at + Math.sin(a) * h] as const; };
    for (let i = 0; i < n; i++) {
      const [[x0, y0], [x1, y1]] = [p(i), p(i + 1)];
      m.quad([x0, y0, b.z1], [x0, y0, b.z0], [x1, y1, b.z0], [x1, y1, b.z1], look.roof, i % 2 ? 0.94 : 1.05);
    }
    for (const z of [b.z0 + 1.4 * k, (b.z0 + b.z1) / 2, b.z1 - 0.2 * k]) m.card([arc(b.x, at, w + 0.5 * k, h + 0.5 * k)], z, "cream", [arc(b.x, at, w - 0.7 * k, h - 0.7 * k)], 0.7 * k);
    m.card([arc(b.x, at, w - 0.4 * k, h - 0.4 * k)], b.z1 - 0.3 * k, "umber", undefined, 0.3);
    for (const a of [0.2, 0.4, 0.6, 0.8]) beam(m, [b.x, at, b.z1 + 0.3 * k], [b.x + Math.cos(a * Math.PI) * (w - 0.6 * k), at + Math.sin(a * Math.PI) * (h - 0.6 * k), b.z1 + 0.3 * k], 0.5 * k, "cream");
    m.card([arc(b.x, at, w * 0.36, h * 0.36)], b.z1 + 0.2 * k, "cream", undefined, 0.6);
    if (main) spire(m, b.x, (b.z0 + b.z1) / 2, 2 * k, at + h - 0.6 * k, at + h + 2.8 * k, 4.4 * k, "cream", look.roof, 8, 0.6 * k);
  },

  /** A hall of old wood: steep gables one out of the other, with crossed horns. */
  stave({ m, b, y, k, main, look, wall }) {
    const z = (b.z0 + b.z1) / 2;
    let at = y;
    for (let t = 0; t < (main ? 3 : 1); t++) {
      const s = 1 - t * 0.3;
      const [w, d, h] = [(b.w / 2) * s, ((b.z1 - b.z0) / 2) * (1 - t * 0.12), (main ? 7.6 : 11.4) * k];
      if (t) m.box(b.x - w, b.x + w, at - 4 * k, at, z - d, z + d, wall);
      m.gable(b.x - w, b.x + w, z - d, z + d, at, h, look.roof, "z", wall, 1.2 * k, 0.8 * k);
      const f = z + d + 1.3 * k;
      for (const x of [-1, 1]) beam(m, [b.x - x * 0.7 * k, at + h - 1.2 * k, f], [b.x + x * 2.4 * k, at + h + 3 * k, f], 0.7 * k, "rust");
      m.card([arc(b.x, at + 0.7 * k, w * 0.2, h * 0.36)], z + d, "dark", undefined, 0.25);
      at += h * 0.86;
    }
    if (main) spire(m, b.x, z, 1.3 * k, at, at + 3 * k, 8 * k, "clay", look.roof, 4, 0.7 * k);
  },

  /** Houses with roofs of ringed stone, like hives. */
  cones({ m, b, y, k, main, look, wall }) {
    const [d, z] = [b.z1 - b.z0, (b.z0 + b.z1) / 2];
    band(m, b, y, 0.8 * k, wall === "cream" ? "sand" : "cream", 0.4 * k);
    const hive = (x: number, zz: number, r: number, up: number) => {
      const ring = [[1.06, 0], [0.98, 0.3], [0.86, 0.6], [0.7, 0.92], [0.52, 1.26], [0.34, 1.6], [0.2, 1.88], [0.14, 2.1]] as const;
      m.turned(x, zz, ring.map(([a, h]) => [a * r, up + h * r] as const), 14, (i) => (i % 2 ? look.roof : wall === "straw" ? "sand" : "straw"));
      finial(m, x, zz, up + 2.1 * r, Math.max(0.5, r * 0.17));
    };
    const n = main ? 1 : Math.max(1, Math.round(b.w / d));
    const r = Math.min(b.w / 2 / n, d / 2 + 0.5);
    for (const x of rows(b.x0, b.x1, n)) hive(x, z, r * (main ? 1 : 0.94), y + 0.8 * k);
    if (main) for (const s of [-1, 1]) hive(b.x + s * (b.w / 2 - r * 0.24), b.z1 - r * 0.24, r * 0.36, y + 0.8 * k);
  },

  /** Flat roofs, low domes, and towers that catch the wind. */
  wind({ m, b, y, k, main, look, wall }) {
    const z = (b.z0 + b.z1) / 2;
    band(m, b, y, 1.5 * k, wall === "cream" ? "sand" : "cream", 0.5 * k);
    const at = y + 1.5 * k;
    const [w, h] = main ? [Math.min(b.w * 0.3, 5.2 * k), 14 * k] : [2.4 * k, 6.6 * k];
    const x = main ? b.x : b.x + b.w * 0.26;
    m.box(x - w, x + w, at, at + h, z - w, z + w, wall);
    for (const s of rows(x - w * 0.86, x + w * 0.86, main ? 4 : 2)) m.box(s - w * (main ? 0.13 : 0.26), s + w * (main ? 0.13 : 0.26), at + h * 0.44, at + h * 0.88, z + w, z + w + 0.25 * k, "dark");
    m.box(x - w - 0.5 * k, x + w + 0.5 * k, at + h * 0.34, at + h * 0.4, z - w - 0.5 * k, z + w + 0.6 * k, "cream");
    m.box(x - w - 0.9 * k, x + w + 0.9 * k, at + h * 0.94, at + h * 1.02, z - w - 0.9 * k, z + w + 0.9 * k, "cream");
    const r = main ? Math.min(b.w * 0.16, 3 * k) : Math.min(b.w * 0.24, 4.4 * k);
    for (const s of main ? [-1, 1] : [-1]) { const c = b.x + s * (main ? b.w / 2 - r : b.w * 0.2); cap(m, BOWL, c, z + (main ? 1.4 * k : 0), at, r, look.roof, 12); finial(m, c, z + (main ? 1.4 * k : 0), at + r * 0.96, 0.8 * k); }
  },
};
export const crown = (m: Model, b: Built, k: number, main: boolean, look: Design, wall: Paper) => CROWNS[look.style]({ m, b, y: b.top, k, main, look, wall });

/** What stands by itself among the houses. h: how high its wall is. r: half as wide as its foot. */
const MARKS: Partial<Record<Style, (m: Model, x: number, z: number, y: number, r: number, h: number, look: Design) => void>> = {
  light(m, x, z, y, r, h, look) {
    const at = (t: number) => [r * (1 - 0.42 * t), y + h * t] as const;
    m.turned(x, z, [[r * 1.3, y], [r * 1.3, y + r * 0.5]], 14, "straw");
    m.turned(x, z, Array.from({ length: 7 }, (_, i) => at(i / 6)), 14, (i) => (i % 2 ? "rust" : "cream"));
    const top = y + h;
    m.turned(x, z, [[r * 0.6, top - r * 0.2], [r * 0.95, top], [r * 0.95, top + r * 0.18]], 14, "umber");
    m.turned(x, z, [[r * 0.46, top + r * 0.18], [r * 0.46, top + r * 1.1]], 10, (i) => (i ? "cream" : "red"));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; m.box(x + Math.sin(a) * r * 0.5 - r * 0.04, x + Math.sin(a) * r * 0.5 + r * 0.04, top + r * 0.18, top + r * 1.1, z + Math.cos(a) * r * 0.5 - r * 0.04, z + Math.cos(a) * r * 0.5 + r * 0.04, "umber"); }
    cap(m, OGEE, x, z, top + r * 1.1, r * 0.6, look.roof, 12);
  },
  mill(m, x, z, y, r, h, look) {
    m.turned(x, z, [[r * 1.18, y], [r * 1.12, y + h * 0.22]], 8, "clay");
    m.turned(x, z, [[r, y + h * 0.2], [r * 0.62, y + h]], 8, "cream");
    m.turned(x, z, [[r * 1.45, y + h * 0.22], [r * 1.45, y + h * 0.25]], 8, "umber");
    cap(m, DOME, x, z, y + h, r * 0.68, look.roof, 10);
    const [f, c, long] = [z + r * 0.9, y + h * 1.02, Math.min(h * 0.55, r * 3.7)];
    beam(m, [x, c, z], [x, c, f + r * 0.2], r * 0.24, "umber");
    for (let i = 0; i < 4; i++) {
      const a = 0.42 + (i / 4) * Math.PI * 2;
      const at = (along: number, side: number) => [x + Math.cos(a) * along * long - Math.sin(a) * side * long, c + Math.sin(a) * along * long + Math.cos(a) * side * long] as const;
      const [p, q, s, t] = [at(0.2, 0), at(1, 0), at(1, 0.24), at(0.2, 0.2)];
      m.card([[[...p, 1], [...q, 1], [...s, 1], [...t, 1]]], f, "sand", undefined, 0.3);
      beam(m, [x, c, f], [...at(1.04, 0), f], r * 0.13, "umber");
      for (const u of [0.2, 0.4, 0.6, 0.8, 1]) beam(m, [...at(u, 0), f + r * 0.12], [...at(u, 0.2 + 0.04 * u), f + r * 0.12], r * 0.07, "umber");
      beam(m, [...at(0.2, 0.2), f + r * 0.12], [...at(1, 0.24), f + r * 0.12], r * 0.07, "umber");
    }
  },
};
export const markOf = (look: Design) => MARKS[look.style];

export const GREEN: Record<Design["tree"], (m: Model, x: number, z: number, h: number) => void> = { cypress, pine, round: (m, x, z, h) => tree(m, x, z, h, "rust") };
