import * as THREE from "three";
import type { Loop, Piece } from "../stage/cut";
import { cutAllSteps, type Palette } from "../stage/paper";

/** The papers of the city. They are the same by day and by night: only the light on them changes. */
const PAPERS = {
  cream: "#fdf1df", sand: "#efd5b3", straw: "#dfb88c", clay: "#cd8a5f", rust: "#ad5230", umber: "#6d3420", dark: "#33190f", red: "#cf4419",
} as const;
export type Paper = keyof typeof PAPERS;
const COLOURS = Object.fromEntries(Object.entries(PAPERS).map(([name, hex]) => [name, new THREE.Color(hex)])) as Record<Paper, THREE.Color>;

type V = readonly [x: number, y: number, z: number];

/** Where one window is, seen from outside. room counts through all the parts of the book in order. */
export interface Pane { x: number; y: number; z: number; w: number; h: number; room: number }

/** Paper bent into solids, all glued into one piece. x runs to the right, y up and z towards the reader. */
export class Model {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  readonly panes: Pane[] = [];
  /** Where smoke can rise. */
  readonly vents: THREE.Vector3[] = [];
  private to = new THREE.Matrix4();
  private seed = 5;

  /** Everything made inside is moved, turned about its own foot and sized. */
  at(x: number, y: number, z: number, make: () => void, turn = 0, size = 1) {
    const before = this.to;
    this.to = before.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(size, size, size)));
    make();
    this.to = before;
  }

  /** The same small differences every time, as if cut by hand. */
  roll() { return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647; }

  private tri(a: V, b: V, c: V, paper: Paper, shade: number) {
    const e = this.to.elements;
    const put = ([x, y, z]: V): V => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
    const [p, q, r] = [put(a), put(b), put(c)];
    const [ux, uy, uz, vx, vy, vz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2], r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    let [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const long = Math.hypot(nx, ny, nz);
    if (long < 1e-9) return;
    [nx, ny, nz] = [nx / long, ny / long, nz / long];
    const tone = COLOURS[paper];
    for (const [x, y, z] of [p, q, r]) {
      this.pos.push(x, y, z);
      this.nor.push(nx, ny, nz);
      if (Math.abs(ny) > 0.7) this.uv.push(x, z);
      else if (Math.abs(nx) > Math.abs(nz)) this.uv.push(z, y);
      else this.uv.push(x, y);
      this.col.push(tone.r * shade, tone.g * shade, tone.b * shade);
    }
  }

  /** Four corners, against the clock when seen from outside. */
  quad(a: V, b: V, c: V, d: V, paper: Paper, shade = 0.965 + this.roll() * 0.05) {
    this.tri(a, b, c, paper, shade);
    this.tri(a, c, d, paper, shade);
  }
  face(a: V, b: V, c: V, paper: Paper, shade = 0.965 + this.roll() * 0.05) { this.tri(a, b, c, paper, shade); }

  /** A slope laid with strips of card, each one lapping over the one below it. a and b are its lower corners. */
  slope(a: V, b: V, c: V, d: V, paper: Paper, strip = 1.7) {
    const mid = (p: V, q: V, t: number): V => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    const [u, w]: V[] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]];
    const up: V = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const long = Math.hypot(...up) || 1;
    const lift = ([x, y, z]: V): V => [x + (up[0] / long) * 0.24, y + (up[1] / long) * 0.24, z + (up[2] / long) * 0.24];
    const n = Math.max(1, Math.round(Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / strip));
    for (let i = 0; i < n; i++) {
      const [l, r, tl, tr] = [mid(a, d, i / n), mid(b, c, i / n), mid(a, d, (i + 1) / n), mid(b, c, (i + 1) / n)];
      const shade = 0.93 + 0.1 * this.roll();
      this.quad(lift(l), lift(r), tr, tl, paper, shade);
      this.quad(l, r, lift(r), lift(l), paper, 1.16);
    }
  }

  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, paper: Paper, top: Paper = paper) {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], paper);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], paper);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], paper);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], paper);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], paper);
  }

  /** A sheet bent round an upright line, through rings of [radius, height]. Few sides make a folded tower, many a dome. */
  turned(x: number, z: number, rings: readonly (readonly [number, number])[], sides: number, paper: Paper | ((ring: number) => Paper), turn = Math.PI / sides) {
    const at = (i: number, [r, y]: readonly [number, number]): V => {
      const a = turn + (i / sides) * Math.PI * 2;
      return [x + Math.sin(a) * r, y, z + Math.cos(a) * r];
    };
    for (let k = 0; k + 1 < rings.length; k++) {
      const [low, high] = [rings[k], rings[k + 1]];
      const tone = typeof paper === "function" ? paper(k) : paper;
      for (let i = 0; i < sides; i++) {
        const [a, b, c, d] = [at(i, low), at(i + 1, low), at(i + 1, high), at(i, high)];
        if (high[0] < 1e-3) this.face(a, b, d, tone);
        else if (low[0] < 1e-3) this.face(a, c, d, tone);
        else this.quad(a, b, c, d, tone);
      }
    }
    const last = rings[rings.length - 1];
    if (last[0] > 1e-3) for (let i = 1; i + 1 < sides; i++) this.face(at(0, last), at(i, last), at(i + 1, last), typeof paper === "function" ? paper(rings.length - 2) : paper, 1);
  }

  /** A roof with two slopes. Its ridge runs across, or towards the reader. eave: how far it hangs over. */
  gable(x0: number, x1: number, z0: number, z1: number, y: number, h: number, paper: Paper, ridge: "x" | "z" = "x", end: Paper | null = null, eave = 0.9, thick = 0.55) {
    if (ridge === "z") {
      const m = (x0 + x1) / 2;
      const k = h / (m - x0);
      const [l, r, low] = [x0 - eave, x1 + eave, y - eave * k];
      const [b, f] = [z0 - eave, z1 + eave];
      this.slope([l, low, b], [l, low, f], [m, y + h, f], [m, y + h, b], paper);
      this.slope([r, low, f], [r, low, b], [m, y + h, b], [m, y + h, f], paper);
      // The thickness of the card, seen from the front.
      this.quad([l, low - thick, f], [m, y + h - thick, f], [m, y + h, f], [l, low, f], paper, 1.12);
      this.quad([m, y + h - thick, f], [r, low - thick, f], [r, low, f], [m, y + h, f], paper, 1.12);
      this.quad([l, low - thick, b], [l, low - thick, f], [l, low, f], [l, low, b], paper, 1.1);
      this.quad([r, low - thick, f], [r, low - thick, b], [r, low, b], [r, low, f], paper, 1.1);
      if (end) this.face([x0, y, z1], [x1, y, z1], [m, y + h, z1], end);
      return;
    }
    const m = (z0 + z1) / 2;
    const k = h / (m - z0);
    const [b, f, low] = [z0 - eave, z1 + eave, y - eave * k];
    const [l, r] = [x0 - eave, x1 + eave];
    this.slope([l, low, f], [r, low, f], [r, y + h, m], [l, y + h, m], paper);
    this.quad([r, low, b], [l, low, b], [l, y + h, m], [r, y + h, m], paper);
    this.quad([l, low - thick, f], [r, low - thick, f], [r, low, f], [l, low, f], paper, 1.14);
    for (const [x, out] of [[x0, -1], [x1, 1]] as const) {
      const [p, q, t]: V[] = [[x, y, z0], [x, y, z1], [x, y + h, m]];
      if (out < 0) this.face(p, q, t, end ?? paper); else this.face(q, p, t, end ?? paper);
    }
  }

  /** A roof with four slopes. ridge: how long the line at its top is, across. */
  hip(x0: number, x1: number, z0: number, z1: number, y: number, h: number, paper: Paper, ridge = 0, eave = 0.9, thick = 0.5) {
    const [l, r, b, f] = [x0 - eave, x1 + eave, z0 - eave, z1 + eave];
    const [m, n] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const [p, q]: V[] = [[m - ridge / 2, y + h, n], [m + ridge / 2, y + h, n]];
    this.slope([l, y, f], [r, y, f], q, p, paper);
    this.slope([r, y, f], [r, y, b], q, q, paper);
    this.quad([r, y, b], [l, y, b], p, q, paper);
    this.slope([l, y, b], [l, y, f], p, p, paper);
    this.quad([l, y - thick, f], [r, y - thick, f], [r, y, f], [l, y, f], paper, 1.16);
    this.quad([r, y - thick, f], [r, y - thick, b], [r, y, b], [r, y, f], paper, 1.1);
    this.quad([l, y - thick, b], [l, y - thick, f], [l, y, f], [l, y, b], paper, 1.1);
  }

  /** The bent roof of Bengal: its eaves and its ridge both bow like a drawn bamboo. */
  bent(x0: number, x1: number, z0: number, z1: number, y: number, h: number, bow: number, paper: Paper, eave = 1) {
    const [n, m, w] = [10, (z0 + z1) / 2, x1 - x0 + eave * 2];
    const row = (i: number) => {
      const u = (i / n) * 2 - 1;
      const x = (x0 + x1) / 2 + (u * w) / 2;
      const drop = bow * u * u;
      return { x, low: y - drop, high: y + h - drop * 0.8 };
    };
    for (let i = 0; i < n; i++) {
      const [a, b] = [row(i), row(i + 1)];
      const [f, k] = [z1 + eave, z0 - eave];
      this.quad([a.x, a.low, f], [b.x, b.low, f], [b.x, b.high, m], [a.x, a.high, m], paper);
      this.quad([b.x, b.low, k], [a.x, a.low, k], [a.x, a.high, m], [b.x, b.high, m], paper);
      this.quad([a.x, a.low - 0.6, f], [b.x, b.low - 0.6, f], [b.x, b.low, f], [a.x, a.low, f], paper, 1.18);
    }
    for (const [s, out] of [[row(0), -1], [row(n), 1]] as const) {
      const [p, q, t]: V[] = [[s.x - out * eave, s.low, z0 - eave], [s.x - out * eave, s.low, z1 + eave], [s.x - out * eave, s.high, m]];
      if (out < 0) this.face(p, q, t, paper, 0.9); else this.face(q, p, t, paper, 0.9);
    }
  }

  /** One flat sheet cut to a shape, its back on z. deep: its thickness, as a share of the card of the story stage. */
  card(cut: Loop[], z: number, paper: Paper, holes?: Loop[], deep = 1) {
    const colour = COLOURS[paper];
    const palette: Palette = (tint) => (tint === "sheet" ? COLOURS.cream.clone() : colour.clone());
    const piece: Piece = { cut, holes, tint: "l3" };
    const steps = cutAllSteps([piece], palette);
    let step = steps.next();
    while (!step.done) step = steps.next();
    const geometry = step.value;
    if (!geometry) return;
    const [p, u, c] = ["position", "uv", "color"].map((name) => geometry.getAttribute(name).array);
    const nor = geometry.getAttribute("normal").array;
    const move = this.to.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, z)).multiply(new THREE.Matrix4().makeScale(1, 1, deep));
    const turn = new THREE.Matrix3().getNormalMatrix(move);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.length / 3; i++) {
      v.fromArray(p, i * 3).applyMatrix4(move);
      this.pos.push(v.x, v.y, v.z);
      v.fromArray(nor, i * 3).applyMatrix3(turn).normalize();
      this.nor.push(v.x, v.y, v.z);
      this.uv.push(u[i * 2], u[i * 2 + 1]);
      this.col.push(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]);
    }
    geometry.dispose();
  }

  /** A window behind a hole in the wall. Its middle is found again after the model has been moved. */
  pane(x: number, y: number, z: number, w: number, h: number, room: number) {
    const p = new THREE.Vector3(x, y, z).applyMatrix4(this.to);
    const s = this.to.getMaxScaleOnAxis();
    this.panes.push({ x: p.x, y: p.y, z: p.z, w: w * s, h: h * s, room });
  }

  vent(x: number, y: number, z: number) { this.vents.push(new THREE.Vector3(x, y, z).applyMatrix4(this.to)); }

  geometry(foot = 0, reach = 9): THREE.BufferGeometry {
    const made = new THREE.BufferGeometry();
    // The foot of everything lies a little in its own shade.
    for (let i = 0; i < this.pos.length; i += 3) {
      const shade = 0.74 + 0.26 * Math.min(1, Math.max(0, (this.pos[i + 1] - foot) / reach));
      this.col[i] *= shade; this.col[i + 1] *= shade * 0.99; this.col[i + 2] *= shade * 0.98;
    }
    for (const [name, data, size] of [["position", this.pos, 3], ["normal", this.nor, 3], ["uv", this.uv, 2], ["color", this.col, 3]] as const) made.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), size));
    return made;
  }
}
