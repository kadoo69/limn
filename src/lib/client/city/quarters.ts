import { disc, band, BOWL, cap, columns, cypress, finial, flue, OGEE, pavilion, pine, spire, teeth, tree, type Built, type Head } from "./kit";
import { box, type Loop } from "../stage/cut";
import { curved } from "./districts";
import type { Model, Paper } from "./solids";
import { uploadQuarter } from "./uploads";

/** One tower of a book seen from close by. Its roof is drawn from its own middle, standing on y = 0. */
export interface Top { index: number; count: number; /** How high the wall under it is. */ wall: number; /** The one the eye goes to first. */ main: boolean; /** The way out from the middle of the place: -1 or 1. */ out: -1 | 1 }
export interface Standing { x: number; foot: number; top: number }

/** How one book is built when it is seen from close by. It keeps the windows, the papers and the roofs it has in the city, so that the reader knows it again. */
export interface Quarter {
  head: Head; trim: Paper; walls: Paper[];
  roof(m: Model, t: Top): void;
  /** What stands behind the towers, such as chimneys. high: the top of the tallest wall. */
  behind?(m: Model, towers: Standing[], high: number): void;
  /** What stands in the court before them. */
  court?(m: Model): void;
  green: (m: Model, x: number, z: number, h: number) => void;
  /** What runs along the front. */
  edge: "wall" | "teeth" | "fence";
}

/** The top of a tower: a sheet of 17.6 across, and 14 from front to back. */
const [H, F] = [8.8, 7];
const ALL: Built = { x0: -H, x1: H, z0: -F, z1: F, top: 0, x: 0, w: H * 2 };
const halves = [-1, 1] as const;
const eye = (m: Model, y: number, r: number, z = F, dark: Paper = "umber") => { m.card([disc(0, y, r * 1.28)], z, "cream", undefined, 0.35); m.card([disc(0, y, r)], z + 0.32, dark, undefined, 0.25); };
const rod = (m: Model, y: number, h: number) => m.turned(0, 2, [[0.14, y], [0.07, y + h]], 4, "umber");
const round = (paper: Paper) => (m: Model, x: number, z: number, h: number) => tree(m, x, z, h, paper);

const QUARTERS: Record<string, Quarter> = {
  "william-james-habit": {
    head: "pointed", trim: "cream", walls: ["sand", "cream", "straw", "sand"], edge: "teeth", green: round("rust"),
    roof(m, { main, out, index, count, wall }) {
      if (!main) {
        m.gable(-H, H, -F, F, 0, 9.6, "umber", "x", "sand");
        spire(m, 0, 0, 1.15, 7, 11, 6.4, "cream", "rust", 6, 0.4);
        if (index === 0 || index === count - 1) spire(m, out * (H + 1.2), 2, 2.5, -wall, 2.4, 9.5, "straw", "rust", 8, 0.7);
        return;
      }
      band(m, ALL, 0, 1, "straw", 0.7);
      m.box(-7.2, 7.2, 1, 9.4, -5.8, 5.8, "sand");
      m.card([disc(0, 5.3, 3.6)], 5.8, "umber", undefined, 0.5);
      m.card([disc(0, 5.3, 3)], 6.2, "cream", undefined, 0.4);
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; const [x, y] = [Math.sin(a) * 2.45, 5.3 + Math.cos(a) * 2.45]; m.box(x - 0.13, x + 0.13, y - 0.13, y + 0.13, 6.5, 6.65, "rust"); }
      m.card([box(-0.2, 5.1, 0.2, 7.5), box(-0.15, 5.1, 1.8, 5.5)], 6.6, "dark", undefined, 0.3);
      m.box(-7.8, 7.8, 9.4, 10.3, -6.4, 6.6, "cream");
      for (const x of halves) for (const z of halves) spire(m, x * 6.9, z * 5.6, 1.15, 7, 11.4, 5, "sand", "rust", 6, 0.35);
      spire(m, 0, 0, 5, 10.3, 11.6, 13, "sand", "rust", 8, 0.9);
      finial(m, 0, 0, 24.4, 1.1);
    },
  },
  "adam-smith-division-of-labour": {
    head: "low", trim: "cream", walls: ["clay", "sand", "straw", "rust"], edge: "wall", green: round("rust"),
    roof(m, { index, count, main }) {
      if (!main && (index === 0 || index === count - 1)) {
        for (const x of [-H, 0]) {
          m.slope([x, 6.6, F + 0.8], [x + H, 0, F + 0.8], [x + H, 0, -F], [x, 6.6, -F], "umber", 2.4);
          m.face([x, 0, F + 0.05], [x + H, 0, F + 0.05], [x, 6.5, F + 0.05], index ? "rust" : "clay");
          m.quad([x, 0, -F], [x, 0, F], [x, 6.6, F], [x, 6.6, -F], "sand");
          m.box(x + 1.2, x + 3.4, 1, 2.7, F + 0.05, F + 0.25, "dark");
        }
        return;
      }
      band(m, ALL, 0, 1, "cream", 0.5);
      for (const s of halves) m.gable(Math.min(0, s * H), Math.max(0, s * H), -F, F + 0.4, 1, 6.4, "umber", "z", index % 2 ? "sand" : "straw", 0.6);
      for (const s of halves) m.card([disc((s * H) / 2, 3.4, 0.95)], F + 0.4, "umber", undefined, 0.3);
    },
    behind(m, towers, high) {
      const gaps = towers.slice(1).map((t, i) => (t.x + towers[i].x) / 2);
      const spots = gaps.length > 1 ? [gaps[0], gaps.at(-1)!] : [-14, 14];
      for (const [x, h, r] of [[spots[0], high + 12, 2.7], [spots[1], high + 19, 2.9], [(towers.at(-1)?.x ?? 0) + 15.5, high * 0.72, 2.3]] as const) {
        m.turned(x * 1.11, -20, [[r * 1.5, 0], [r * 1.35, 12], [r * 0.92, h - 2], [r * 1.3, h - 1.2], [r * 1.3, h + 0.9], [r, h + 0.9]], 12, (k) => (k === 3 || k === 2 ? "cream" : "rust"));
        m.turned(x * 1.11, -20, [[r * 1.13, h * 0.62], [r * 1.09, h * 0.62 + 1.2]], 12, "cream");
      }
    },
  },
  "seneca-shortness-of-life": {
    head: "round", trim: "straw", walls: ["cream", "sand", "cream"], edge: "wall", green: cypress,
    roof(m, { main }) {
      if (!main) { band(m, ALL, 0, 0.7, "sand", 0.3); return m.hip(-H, H, -F, F, 0.8, 6, "rust", 9, 1.6); }
      band(m, ALL, 0, 0.9, "cream", 0.6);
      columns(m, -H, H, F - 1.4, 0.9, 6.4, 6, "cream", 0.62);
      m.box(-H + 1, H - 1, 0.9, 7.3, -F, 2, "umber");
      m.box(-H - 0.5, H + 0.5, 7.3, 8.3, -F, F + 0.4, "sand");
      m.gable(-H, H, -F, F + 0.2, 8.3, 5, "rust", "z", "cream", 0.9);
      eye(m, 10.1, 0.9, F + 0.2, "clay");
    },
  },
  "gandhi-hind-swaraj": {
    head: "flat", trim: "clay", walls: ["cream", "sand", "cream"], edge: "fence", green: round("rust"),
    roof(m, { main }) {
      if (main) { m.box(-5.4, 5.4, 0, 9, -5, 5, "sand"); for (const x of [-2.6, 2.6]) m.box(x - 1, x + 1, 5, 7.6, 5, 5.15, "umber"); m.hip(-5.4, 5.4, -5, 5, 9, 5, "clay", 3, 1.5); }
      m.hip(-H, H, -F, F + 2, 0, main ? 5.4 : 7.4, "clay", main ? 11 : 7, 1.9);
    },
    court(m) {
      const spokes = Array.from({ length: 8 }, (_, i): Loop => { const a = (i / 8) * Math.PI * 2; const [c, s] = [Math.cos(a), Math.sin(a)]; return [[c * 0.3 - s * 0.13, 3.4 + s * 0.3 + c * 0.13, 1], [c * 2.5 - s * 0.13, 3.4 + s * 2.5 + c * 0.13, 1], [c * 2.5 + s * 0.13, 3.4 + s * 2.5 - c * 0.13, 1], [c * 0.3 + s * 0.13, 3.4 + s * 0.3 - c * 0.13, 1]]; });
      m.at(-13.4, 0, 11, () => { m.card([disc(0, 3.4, 2.9)], 0, "rust", [disc(0, 3.4, 2.35)], 0.5); m.card([...spokes, disc(0, 3.4, 0.55), box(-3.4, 0, 3.4, 0.7)], 0.1, "rust", undefined, 0.4); }, 0.12, 1.05);
    },
  },
  "thoreau-walden": {
    head: "flat", trim: "straw", walls: ["clay", "straw", "clay"], edge: "fence", green: pine,
    roof(m, { main, out }) {
      m.gable(-H, H, -F, F + 0.6, 0, main ? 11 : 9, "umber", "z", main ? "straw" : "clay", 1.7, 0.8);
      eye(m, 3.8, 1, F + 0.6, "dark");
      flue(m, (main ? 1 : out) * (H - 2), -2, 0, main ? 11.5 : 10.5, "clay", "straw", 0, 3);
    },
    behind(m, towers, high) { towers.forEach(({ x }, i) => { for (const d of [-13, 12]) pine(m, (x + d) * 1.2, -36, high * (0.78 + 0.16 * m.roll()), i % 2 ? "umber" : "dark"); }); },
  },
  "emerson-self-reliance": {
    head: "flat", trim: "straw", walls: ["cream", "cream", "sand"], edge: "fence", green: round("clay"),
    roof(m, { main }) {
      if (main) { m.gable(-H, H, -F, F + 0.4, 0, 9.6, "umber", "z", "cream", 1); eye(m, 3.6, 1.25, F + 0.4); }
      else { m.gable(-H, H, -F, F, 0, 7.4, "umber", "x", "cream", 1); m.box(-2.4, 2.4, 0, 4.6, 2, F, "cream"); m.box(-1.2, 1.2, 1, 3.6, F, F + 0.15, "umber"); m.gable(-2.4, 2.4, 2, F, 4.6, 2.6, "umber", "z", "cream", 0.5, 0.35); }
      for (const x of main ? halves : []) flue(m, x * 6.6, -3, 0, 12, "rust", "cream", 2, 2.8);
    },
  },
  "franklin-autobiography": {
    head: "low", trim: "cream", walls: ["clay", "rust", "rust"], edge: "wall", green: round("umber"),
    roof(m, { main, out }) {
      band(m, ALL, 0, 0.9, "cream", 0.5);
      if (!main) {
        m.gable(-H, H, -F, F + 0.4, 0.9, 8.4, "dark", "z", out < 0 ? "clay" : "rust", 0.9);
        eye(m, 4, 1.15, F + 0.4);
        for (const x of halves) flue(m, x * (H - 1.4), -3, 0, 8.6, "rust", "cream", 0, 2.6);
        return rod(m, 9, 8);
      }
      m.gable(-H, H, -F, F, 0.9, 5, "dark", "x", "rust");
      m.box(-4, 4, 0.9, 9, -3.6, 4.4, "rust");
      m.box(-4.6, 4.6, 9, 9.9, -4.2, 5, "cream");
      eye(m, 6.4, 1.6, 4.4);
      m.turned(0, 0.4, [[3.6, 9.9], [3.4, 13.4], [4, 13.7], [2.1, 15.4], [1.8, 17.4], [2.2, 17.7], [0.8, 20], [0, 25]], 8, (k) => (k < 1 ? "cream" : k < 3 ? "clay" : k < 4 ? "cream" : "clay"));
    },
  },
  "bacon-essays": {
    head: "flat", trim: "cream", walls: ["clay", "cream", "clay"], edge: "teeth", green: round("umber"),
    roof(m, { main, wall }) {
      if (main) {
        band(m, ALL, 0, 1, "straw"); teeth(m, ALL, 1, "cream", 1.5);
        for (const x of halves) {
          m.turned(x * (H + 1.4), F - 2, [[2.9, -wall], [2.9, 6]], 8, "sand");
          for (const y of [-22, -5]) m.turned(x * (H + 1.4), F - 2, [[3.2, y], [3.2, y + 0.8]], 8, "cream");
          m.turned(x * (H + 1.4), F - 2, [[3.4, 5.4], [3.4, 6.4]], 8, "cream");
          cap(m, OGEE, x * (H + 1.4), F - 2, 6.4, 3.3, "rust", 8); finial(m, x * (H + 1.4), F - 2, 14.4, 1);
        }
        return m.card([[[-2.6, 1, 1], [2.6, 1, 1], [2.6, 5.6, 1], [1.8, 6.8], [0, 7.8, 1], [-1.8, 6.8], [-2.6, 5.6, 1]]], F + 0.9, "umber", undefined, 0.4);
      }
      band(m, ALL, 0, 0.9, "cream", 0.4);
      for (const s of halves) m.gable(Math.min(0, s * H), Math.max(0, s * H), -F, F + 0.4, 0.9, 7.6, "umber", "z", "sand", 0.5);
      for (const d of [-2.6, 0, 2.6]) m.turned(d, -4, [[1.2, 0], [1, 12.6], [1.6, 13], [1.35, 14.6]], 6, "rust");
    },
  },
  "marcus-aurelius-meditations": {
    head: "round", trim: "cream", walls: ["clay", "sand", "clay"], edge: "teeth", green: cypress,
    roof(m, { main }) {
      band(m, ALL, 0, 1.2, main ? "cream" : "sand", 0.8);
      if (!main) return teeth(m, ALL, 1.2, "clay", 1.5);
      m.card([[[-H - 0.9, 1.2, 1], [H + 0.9, 1.2, 1], [0, 6.6, 1]]], F, "cream", undefined, 0.9);
      m.gable(-H, H, -F, F, 1.2, 5.4, "clay", "z", null, 0.9);
      m.turned(0, -8, [[8.6, 0], [8.6, 6.4], [9.1, 6.6], [9.1, 7.6], [8.2, 7.6]], 18, "straw");
      cap(m, BOWL, 0, -8, 7.6, 8.2, "rust", 18);
    },
    behind(m, towers, high) {
      const x = (towers.length > 1 ? (towers[0].x + towers[1].x) / 2 : -14) * 1.12;
      const h = high + 6;
      m.box(x - 4.4, x + 4.4, 0, 12, -24.4, -15.6, "sand");
      m.turned(x, -20, [[3.6, 12], [3.6, 13.6], [2.6, 14.2], [2.35, h], [3.7, h + 1], [3.7, h + 2.4]], 14, "cream");
      for (let y = 17; y < h - 3; y += 5) m.turned(x, -20, [[2.85, y], [2.85, y + 1.5]], 14, "clay", y);
      m.turned(x, -20, [[1.2, h + 2.4], [0.9, h + 5], [1.1, h + 6.6], [0.45, h + 7.8], [0.6, h + 8.7], [0, h + 9.6]], 8, "rust");
    },
  },
  "premchand-sahitya-ka-uddeshya": {
    head: "cusped", trim: "cream", walls: ["clay", "sand", "cream", "clay"], edge: "wall", green: round("umber"),
    roof(m, { index, count }) {
      band(m, ALL, 0, 1, index % 2 ? "clay" : "cream", 0.9);
      const outer = index === 0 || index === count - 1;
      pavilion(m, 0, 0, 1, outer ? 4.4 : 3.6, "sand", "rust");
      for (const x of outer ? [] : halves) pavilion(m, x * 6.4, 3, 1, 2, "sand", "clay");
      if (outer) for (const x of halves) { m.box(x * 7.6 - 0.8, x * 7.6 + 0.8, 1, 3.6, F - 1.6, F + 0.2, "cream"); finial(m, x * 7.6, F - 0.7, 4, 0.8); }
    },
  },
  "tagore-nationalism": {
    head: "cusped", trim: "cream", walls: ["clay", "rust", "straw"], edge: "wall", green: round("rust"),
    roof(m, { main }) {
      m.bent(-H, H, -F, F, 1.2, main ? 5.2 : 8, 3, main ? "umber" : "rust", 1.8);
      if (!main) { for (const d of [-4, 0, 4]) finial(m, d, 0, 8.9 - Math.abs(d) * 0.12, 1.05); return; }
      m.box(-5, 5, 3, 11.4, -4.6, 4.6, "clay");
      for (const x of [-2.4, 2.4]) m.card([[[x - 1.2, 5, 1], [x + 1.2, 5, 1], [x + 1.2, 8.4, 1], [x + 0.75, 9.7], [x, 10.4, 1], [x - 0.75, 9.7], [x - 1.2, 8.4, 1]]], 4.6, "umber", undefined, 0.3);
      m.bent(-5, 5, -4.6, 4.6, 12, 2.4, 1.5, "umber", 1.4);
      m.turned(0, 0, [[4.2, 12.6], [3.9, 15.4], [2.9, 18.4], [1.5, 20.6], [0, 22]], 8, "rust");
      finial(m, 0, 0, 22.2, 1.1);
      for (const x of halves) { m.turned(x * 7.7, 4, [[1.7, -1], [1.7, 3.6], [2.1, 3.9], [1.3, 7.4], [0, 10.4]], 8, (k) => (k < 1 ? "clay" : "rust")); finial(m, x * 7.7, 4, 10.6, 0.8); }
    },
  },
  "wollstonecraft-rights-of-woman": {
    head: "round", trim: "cream", walls: ["rust", "cream", "clay"], edge: "wall", green: round("rust"),
    roof(m, { main, out }) {
      if (!main) {
        m.gable(-H + 0.6, H - 0.6, -F, F - 0.6, 0, 8.4, "umber", "z", null, 0);
        m.card([curved(0, -0.1, H * 2 + 1.2, 12)], F - 0.2, "cream", undefined, 0.6);
        return m.card([curved(0, -0.1, H * 2 - 1.4, 10.4)], F + 0.32, out < 0 ? "rust" : "clay", [disc(0, 5, 1.5)], 0.5);
      }
      band(m, ALL, 0, 1, "sand", 0.7);
      m.hip(-H, H, -F, F, 1, 7, "umber", 5, 1.2);
      m.box(-3, 3, 7, 9.4, -3, 3, "sand");
      for (const x of halves) for (const z of halves) m.box(x * 2.3 - 0.4, x * 2.3 + 0.4, 9.4, 15, z * 2.3 - 0.4, z * 2.3 + 0.4, "cream");
      m.turned(0, 0, [[1.7, 10.4], [1.35, 11.8], [0.7, 13.6], [0, 14.2]], 10, "red");
      m.box(-3.4, 3.4, 15, 15.8, -3.4, 3.4, "cream");
      cap(m, OGEE, 0, 0, 15.8, 3, "rust", 8);
    },
  },
  "mill-on-liberty": {
    head: "low", trim: "cream", walls: ["straw", "cream", "sand"], edge: "fence", green: round("umber"),
    roof(m, { main, out }) {
      band(m, ALL, 0, 1.2, "cream", 0.6);
      const [y, h, k, f] = [1.2, main ? 8.4 : 6.8, 2.4, F + 0.4];
      m.slope([-H, y, f], [H, y, f], [H - 0.4, y + h, f - k], [-H + 0.4, y + h, f - k], "umber");
      for (const x of halves) { const [a, b] = x < 0 ? [-F, f] : [f, -F]; m.quad([x * H, y, a], [x * H, y, b], [x * (H - 0.4), y + h, b === f ? f - k : b], [x * (H - 0.4), y + h, a === f ? f - k : a], "umber"); }
      m.box(-H + 0.2, H - 0.2, y + h - 0.2, y + h + 0.5, -F, f - k + 0.4, "dark");
      for (const x of [-4.2, 4.2]) {
        m.box(x - 1.9, x + 1.9, y + 0.6, y + 4.6, f - 3.4, f, "cream");
        m.box(x - 1.05, x + 1.05, y + 1.2, y + 4, f, f + 0.15, "dark");
        m.gable(x - 1.9, x + 1.9, f - 3.4, f, y + 4.6, 1.9, "rust", "z", "cream", 0.4, 0.4);
      }
      for (const x of main ? halves : [out]) flue(m, x * (H - 2.2), -2, y + h, main ? 5 : 6.6, "rust", "cream", 3, 4);
    },
  },
  "dostoevsky-white-nights": {
    head: "flat", trim: "cream", walls: ["sand", "clay", "straw", "cream"], edge: "fence", green: round("umber"),
    // The even fronts of one street, under one line of roofs.
    roof(m, { index }) {
      band(m, ALL, 0, 0.9, "cream", 0.5);
      for (let i = 0; i < 9; i++) m.box(-H + i * 2.12, -H + i * 2.12 + 0.7, 0.9, 1.7, F - 0.3, F + 0.9, "cream");
      band(m, ALL, 1.7, 0.8, "cream", 1.1);
      m.hip(-H, H, -F, F, 2.5, 4.2, index % 2 ? "umber" : "rust", 11, 0.6);
      flue(m, index % 2 ? 5.4 : -5.4, -2, 3.4, 6, "clay", "cream", 2, 3);
    },
    // The gilded needle over the river.
    behind(m, towers, high) {
      const x = (towers.length > 1 ? (towers[0].x + towers[1].x) / 2 : -14) * 1.13;
      m.box(x - 4.6, x + 4.6, 0, high - 10, -25, -16, "cream");
      m.box(x - 5.2, x + 5.2, high - 10, high - 8.8, -25.6, -15.4, "straw");
      columns(m, x - 4.2, x + 4.2, -16.8, high - 8.8, 7, 5, "cream", 0.5);
      m.box(x - 2.8, x + 2.8, high - 8.8, high - 1.8, -23.4, -18.2, "sand");
      m.box(x - 4.9, x + 4.9, high - 1.8, high - 0.8, -25.2, -15.8, "cream");
      cap(m, BOWL, x, -20.5, high - 0.8, 4, "umber", 12);
      m.turned(x, -20.5, [[1.5, high + 2.6], [1.5, high + 4.6], [0.9, high + 5.2], [0, high + 22]], 8, "straw");
    },
    // A bridge over the canal, with nobody else on it.
    court(m) {
      m.at(-14, 0, 11, () => {
        const over = (r: number, y: number): Loop => Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1 - i / 12); return [Math.cos(a) * r, y + Math.sin(a) * r * 0.42, 1]; });
        m.card([[...over(6.4, 0.6), [6.4, 0, 1], ...over(3.9, 0).toReversed(), [-6.4, 0, 1]]], 0, "cream", undefined, 1.6);
        m.card([[...over(6.4, 2.4), ...over(6.4, 1.9).toReversed()]], 0.2, "umber", undefined, 0.3);
        for (let i = 1; i < 12; i++) { const a = Math.PI * (1 - i / 12); const [x, y] = [Math.cos(a) * 6.4, Math.sin(a) * 2.69]; m.box(x - 0.1, x + 0.1, y + 0.5, y + 2.1, 0.1, 0.3, "umber"); }
      }, 0.1, 0.95);
    },
  },
  "austen-pride-and-prejudice": {
    head: "flat", trim: "cream", walls: ["sand", "cream", "straw", "sand"], edge: "fence", green: round("clay"),
    roof(m, { main, out }) {
      band(m, ALL, 0, 0.9, "cream", 0.5);
      if (main) {
        columns(m, -H + 0.6, H - 0.6, F - 0.6, 0.9, 6.6, 4, "cream", 0.72);
        m.box(-H + 0.6, H - 0.6, 0.9, 7.5, -F, 3, "sand");
        m.box(-1.5, 1.5, 0.9, 5.6, 3, 3.2, "umber");
        m.box(-H - 0.6, H + 0.6, 7.5, 8.5, -F, F + 0.6, "cream");
        m.gable(-H, H, -F, F + 0.3, 8.5, 4.8, "umber", "z", "cream", 0.8);
        return eye(m, 10.2, 0.95, F + 0.3);
      }
      m.hip(-H, H, -F, F, 0.9, 5.6, "umber", 9, 0.9);
      flue(m, out * 4.6, -1.6, 3, 7.4, "clay", "cream", 3, 3.4);
    },
  },
  "wilde-dorian-gray": {
    head: "low", trim: "cream", walls: ["rust", "clay", "rust", "clay"], edge: "wall", green: round("straw"),
    roof(m, { main, out, index, wall }) {
      band(m, ALL, 0, 0.9, "cream", 0.5);
      if (main) {
        // The studio, with its great window to the north.
        m.box(-H, H, 0.9, 9.8, -F, F - 0.6, "rust");
        m.card([box(-7.6, 1.6, 7.6, 9.2)], F - 0.5, "cream", undefined, 0.4);
        m.card([box(-7, 2.2, 7, 8.6)], F - 0.1, "straw", undefined, 0.3);
        for (let i = 1; i < 6; i++) m.box(-7 + (i * 14) / 6 - 0.16, -7 + (i * 14) / 6 + 0.16, 2.2, 8.6, F, F + 0.4, "umber");
        for (const y of [4.2, 6.3]) m.box(-7, 7, y, y + 0.3, F, F + 0.4, "umber");
        m.box(-H - 0.6, H + 0.6, 9.8, 10.6, F - 1.4, F + 0.6, "cream");
        return m.slope([-H - 0.6, 10.6, F + 0.4], [H + 0.6, 10.6, F + 0.4], [H + 0.6, 14, -F], [-H - 0.6, 14, -F], "umber");
      }
      if (index % 2) { m.hip(-H, H, -F, F, 0.9, 6.6, "umber", 6, 0.9); return flue(m, out * 6, -2.4, 2, 8.4, "rust", "cream", 2, 3); }
      m.gable(-H, H, -F, F + 0.4, 0.9, 8, "umber", "z", "clay", 0.9);
      eye(m, 4, 1.15, F + 0.4);
      spire(m, out * (H + 1), 2, 2.7, -wall, 3, 10, "clay", "umber", 8, 0.7);
      finial(m, out * (H + 1), 2, 13.2, 0.9);
    },
  },
  "fitzgerald-great-gatsby": {
    head: "round", trim: "straw", walls: ["cream", "sand", "cream", "straw", "cream"], edge: "wall", green: cypress,
    roof(m, { main, index }) {
      band(m, ALL, 0, 1, "straw", 0.7);
      const [h, k, f] = [main ? 10.5 : 6.6, main ? 2.8 : 2, F + 0.4];
      if (index === 0) {
        // The tower on one side.
        teeth(m, ALL, 1, "cream", 1.5);
        spire(m, 0, 0, 5, 1, 7.4, 13, "cream", "umber", 12, 1);
        return finial(m, 0, 0, 20.4, 1.1);
      }
      m.slope([-H, 1, f], [H, 1, f], [H - k, 1 + h, f - k], [-H + k, 1 + h, f - k], "umber");
      m.quad([H, 1, f], [H, 1, -F], [H - k, 1 + h, -F + k], [H - k, 1 + h, f - k], "umber");
      m.quad([-H, 1, -F], [-H, 1, f], [-H + k, 1 + h, f - k], [-H + k, 1 + h, -F + k], "umber");
      m.box(-H + k - 0.3, H - k + 0.3, 1 + h, 1.7 + h, -F + k - 0.3, f - k + 0.3, "straw");
      for (const x of main ? halves : [0]) {
        m.box(x * 3.4 - 1.7, x * 3.4 + 1.7, 1.8, 5.6, f - 3.4, f, "cream");
        m.card([[[x * 3.4 - 1, 2.4, 1], [x * 3.4 + 1, 2.4, 1], [x * 3.4 + 1, 4.4, 1], [x * 3.4, 5.2], [x * 3.4 - 1, 4.4, 1]]], f + 0.05, "dark", undefined, 0.2);
        m.gable(x * 3.4 - 1.7, x * 3.4 + 1.7, f - 3.4, f, 5.6, 1.7, "straw", "z", "cream", 0.4, 0.4);
      }
      if (main) for (const x of halves) finial(m, x * 5, 0, h + 2, 1.4);
      else flue(m, index % 2 ? 5.4 : -5.4, -2, h, 5, "sand", "cream", 2, 3);
    },
  },
  "shelley-frankenstein": {
    head: "pointed", trim: "clay", walls: ["straw", "sand", "clay", "straw"], edge: "teeth", green: pine,
    roof(m, { main, out }) {
      const h = main ? 19 : 13;
      m.gable(-H, H, -F, F + 0.4, 0, h, "umber", "z", main ? "sand" : "straw", 1);
      // The beams in the gable, and one round window at the top of the house.
      m.box(-H + 0.6, H - 0.6, 0, 0.7, F + 0.4, F + 0.9, "umber");
      const beam = h * 0.3;
      const half = H * (1 - beam / h) - 0.3;
      m.box(-half, half, beam, beam + 0.6, F + 0.4, F + 0.9, "umber");
      for (const x of [-3.6, 0, 3.6]) m.box(x - 0.3, x + 0.3, 0.7, beam, F + 0.4, F + 0.85, "umber");
      eye(m, beam + (main ? 4.4 : 2.7), main ? 2.1 : 1.1, F + 0.4, main ? "red" : "dark");
      if (main) return rod(m, h - 0.4, 8);
      flue(m, out * 5.6, -3, 2, h - 2, "clay", "straw", 1, 2.6);
    },
  },
};

export const quarterOf = (bookId: string): Quarter => QUARTERS[bookId] ?? uploadQuarter(bookId);
