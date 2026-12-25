import * as THREE from "three";
import type { Place, Run } from "@/components/citadel/layout";
import type { Shot, Stage } from "@/components/citadel/camera";
import { box, type Loop } from "../stage/cut";
import { bush, cloud, NEAR, nearWindow, pine, star } from "./kit";
import { street } from "./land";
import { clamp, daylight, flat, glide, inks, mix, moon, patches, smooth, stand, STARS, upright, type Patch } from "./look";
import { quarterOf, type Standing } from "./quarters";
import { Model } from "./solids";

/** One book seen from close by: its towers are the parts and its windows are the ideas. Every measure comes from the place the buttons are laid out by, so a window in the picture is always under its button. One unit here is ten of the drawing. */

/** What is seen of one room from outside. light runs from 0 to 1. A room with a thing in it has its window open. */
export interface RoomLook { light: number; look: "shut" | "bare" | "thing" }
export interface InsideSpec { key: string; bookId: string; place: Place; rooms: RoomLook[] }
export interface Inside {
  key: string;
  /** Puts the eye before one point of the drawing. */
  aim(stage: Stage, shot: Shot): void;
  dress(rooms: RoomLook[]): void;
  touch(room: number | null): void;
  /** Stands it up out of the page. Without this it already stands. */
  rise(): void;
  /** It is up, so what stands in its windows has something to stand on. */
  stands(): boolean;
  /** Moves everything on by so many seconds. True while something still moves. lean: where the hand is, from -1 to 1. */
  step(dt: number, night: number, lean: { x: number; y: number }, from?: Away): boolean;
  draw(): void;
  /** Everything that has to be sent to the graphics card before it is first seen, a piece at a time. Each one is done within a frame, before the frame is drawn. */
  chores: (() => void)[];
  dispose(): void;
}
/** The whole picture seen smaller, and that many pixels to the side: the way it looks through a gate that is still some way off. */
export interface Away { pull: number; dx: number; dy: number }
const HERE: Away = { pull: 1, dx: 0, dy: 0 };
/** What the page holds of it while a reader is there. */
export interface Near {
  /** The eye has moved. Draws at once, so the picture and what lies over it never part. */
  look(stage: Stage, shot: Shot): void;
  dress(rooms: RoomLook[]): void;
  touch(room: number | null): void;
  lamp(on: boolean): void;
  /** Settles when the reader stands inside. */
  there: Promise<void>;
  /** The page needs it no more. It is kept for a moment, in case the reader only sets out on a walk. */
  leave(): void;
}
export interface Tools { gl: THREE.WebGLRenderer; grain: THREE.Texture; night: number; quiet: boolean; pause: (always?: boolean) => Promise<void> }

/** How far the eye stands from the walls when the whole place is seen. */
const EYE = 165;
/** Where the light burns behind an open window, and where the walls of its niche end. */
const NICHE = 5.2;
const BACK = 14;
const RISE = { each: 0.8, spread: 0.7 };
const LIGHT = { from: 0.9, spread: 0.9 };

export async function buildInside(spec: InsideSpec, tools: Tools, tall: boolean): Promise<Inside> {
  const { gl, grain, quiet, pause } = tools;
  const { place, bookId } = spec;
  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T) => { owned.push(thing); return thing; };
  const { paper, uniforms, paneInk, haloInk } = inks(keep, grain, tools.night > 0.5);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const whole = new THREE.Group();
  scene.add(whole);
  const X = (x: number) => (x - place.w / 2) / 10;
  const Y = (y: number) => (place.ground - y) / 10;
  const look = quarterOf(bookId);
  const towers = place.towers.map((t) => ({ ...t, x: X(t.x), foot: Y(t.foot), top: Y(t.eave), sills: t.sills.map(Y) }));
  const count = towers.length;
  const high = Math.max(20, ...towers.map((t) => t.top));
  const highest = towers.filter((t) => t.top > high - 0.1);
  const main = highest[Math.floor((highest.length - 1) / 2)]?.index ?? 0;
  const half = X(place.wall[1]);
  /** The height of the eye when the whole place is seen. */
  const level = clamp(high * 0.46, 26, 46);
  // The page comes so far forward that its edge is seen just above the names.
  const deep = (9.6 * EYE) / (level + 9.6);
  /** Something further back is seen smaller and nearer to the eye. This puts it where it should be seen. */
  const back = (x: number, y: number, z: number) => { const k = (EYE - z) / EYE; return [x * k, level + (y - level) * k] as const; };
  /** Half of what a screen of this shape shows, so that the sky is filled to its sides and nothing is cut by them. */
  const { width, height } = gl.domElement.getBoundingClientRect();
  const small = window.matchMedia("(pointer: coarse)").matches || Math.min(width, height) < 600;
  const sight = (width / 2 / Math.max(1, height - 76)) * (place.h / 10);
  let rooms = spec.rooms;
  const starts: number[] = [];
  let total = 0;
  for (const t of towers) { starts.push(total); total += t.sills.length; }

  const solid = (m: Model, reach?: number, foot?: number) => {
    const mesh = new THREE.Mesh(keep(m.geometry(foot, reach)), paper);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
  };

  // The page it stands on, a little hollow at the fold.
  const land = new Model();
  const wide = 92;
  {
    const n = 40;
    const at = (i: number) => (i / n) * 2 - 1;
    const dip = (u: number) => -2.2 * Math.exp(-((u * 15) ** 2)) - 0.9 * u ** 8;
    for (let i = 0; i < n; i++) {
      const [a, b] = [at(i), at(i + 1)];
      const shade = 1 - 0.34 * Math.exp(-(((a + b) * 6) ** 2));
      land.quad([a * wide, dip(a), deep], [b * wide, dip(b), deep], [b * wide, dip(b), -60], [a * wide, dip(a), -60], "sand", shade * 1.07);
      for (let k = 0; k < 4; k++) land.quad([a * wide, dip(a) - (k + 1) * 0.72, deep + k * 0.05], [b * wide, dip(b) - (k + 1) * 0.72, deep + k * 0.05], [b * wide, dip(b) - k * 0.72, deep + k * 0.05], [a * wide, dip(a) - k * 0.72, deep + k * 0.05], "straw", k % 2 ? 0.94 : 1.02);
    }
    land.box(-wide - 2.4, wide + 2.4, -5.2, -3.3, -62, deep + 1.2, "rust");
  }
  await pause();

  // The ribbon comes over the edge of the page, through the gate and up to the towers.
  const raised = place.terraces.map(([a, b]) => [X(a), X(b)] as const);
  const under = raised.find(([a, b]) => a < 0 && b > 0);
  const gate = Math.min(13, deep - 11);
  const arrive = under ? 6.4 : 1.4;
  street(land, [[0, deep + 0.05], [0, gate + 2], [0, arrive + 3], [0, arrive]], 0.2, 1.8);
  land.quad([-1.8, -4.7, deep + 1.4], [0, -3.5, deep + 1.4], [0, 0.2, deep + 0.3], [-1.8, 0.2, deep + 0.3], "red", 0.94);
  land.quad([0, -3.5, deep + 1.4], [1.8, -4.7, deep + 1.4], [1.8, 0.2, deep + 0.3], [0, 0.2, deep + 0.3], "red", 0.94);
  const terrace = 6.6;
  for (const [a, b] of raised) {
    land.box(a + 0.6, b - 0.6, 0, terrace - 0.9, -BACK - 4, 4.8, "clay");
    land.box(a, b, terrace - 0.9, terrace, -BACK - 5, 5.6, "straw", "sand");
    land.box(a - 0.4, b + 0.4, 0, 1.4, -BACK - 4, 6.2, "rust");
  }
  if (under) for (let k = 0; k < 8; k++) {
    const [y, z] = [((k + 1) / 8) * terrace, 5.6 + (8 - k) * 0.8];
    land.box(-3.4, 3.4, 0, y, 4, z, "cream");
    land.box(-1.8, 1.8, y - 0.8, y + 0.1, z - 0.8, z + 0.1, "red");
  }
  await pause();

  // The front: a low wall, teeth or a fence, and the gate in the middle of it. It folds down into the page when the eye goes past it.
  const fore = new Model();
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-half - 4, -6.4] : [6.4, half + 4];
    if (look.edge === "fence") {
      for (let x = a; x < b; x += 1.9) fore.box(x, x + 0.8, 0, 3.4, gate - 0.4, gate, "cream");
      for (const y of [1, 2.4]) fore.box(a, b, y, y + 0.45, gate - 0.8, gate - 0.4, "sand");
    } else {
      fore.box(a, b, 0, 2.6, gate - 1.6, gate, "sand");
      fore.box(a - 0.3, b + 0.3, 2.6, 3.2, gate - 1.9, gate + 0.3, "cream");
      if (look.edge === "teeth") for (let x = a + 0.3; x < b - 1.4; x += 3) fore.box(x, x + 1.6, 3.2, 4.5, gate - 1.4, gate, "sand");
    }
    for (const [share, r] of [[0.16, 1.5], [0.34, 1.1], [0.42, 1.7], [0.63, 1.3], [0.82, 1.8], [0.95, 1.2]]) bush(fore, s * (7 + share * (half - 4)), gate + 3.4 + ((share * 37) % 2), r, share > 0.5 ? "umber" : "rust");
  }
  fore.at(0, 0, gate - 0.4, () => {
    const arch: Loop = [[-3.2, 0, 1], [3.2, 0, 1], [3.2, 5.4, 1], [2.6, 7.6], [0, 9.2], [-2.6, 7.6], [-3.2, 5.4, 1]];
    fore.card([[[-6.2, 0, 1], [6.2, 0, 1], [6.2, 11.2, 1], [4, 11.2, 1], [0, 14.4, 1], [-4, 11.2, 1], [-6.2, 11.2, 1]]], -0.8, "sand", [arch], 1.7);
    fore.card([arch.map(([a, b, c]) => (c ? [a * 1.24, b * 1.09, 1] : [a * 1.24, b * 1.09]) as Loop[number])], 0.7, "cream", [arch], 0.6);
    fore.box(-6.6, 6.6, 10.7, 11.4, -1.1, 1.3, "cream");
    for (const s of [-1, 1]) {
      fore.turned(s * 7.6, 0, [[2.1, 0], [2.1, 10.6]], 8, "clay");
      fore.turned(s * 7.6, 0, [[2.7, 10.4], [2.7, 11]], 8, "cream");
      fore.turned(s * 7.6, 0, [[2.7, 11], [1.3, 13.4], [0, 16.4]], 8, "umber");
    }
  }, 0, 0.52);
  look.court?.(fore);
  const front = solid(fore);
  whole.add(front);
  await pause();

  // Gardens at both sides, and two paper hills behind.
  for (const s of [-1, 1]) {
    for (const [x, z, h] of [[half + 6, -8, 17], [half + 13, -17, 22], [half + 15, 3, 12], [half + 25, -11, 18], [half + 34, -20, 15], [half + 37, 0, 11]]) if (x < wide - 4) look.green(land, s * x, z, h * (0.92 + 0.16 * land.roll()));
    for (const [x, z, h] of [[half + 24, 13, 12], [half + 32, 11, 19], [half + 40, 15, 10]]) if (x < wide - 4) pine(land, s * x, z, h);
    for (const [x, z, r] of [[half + 8, 4, 2.4], [half + 13, 10, 1.8], [half + 21, 13, 2.2], [half + 30, 6, 2.6], [half + 38, 11, 1.7]]) if (x < wide - 4) bush(land, s * x, z, r, "umber");
  }
  const ground = solid(land);
  whole.add(ground);
  await pause();

  // Their foot goes out into the air, so no edge of them is ever seen.
  const ridges = [{ z: -46, rise: 25, grow: 14, seed: 4.2, day: "#efcda6", dark: "#472617" }, { z: -34, rise: 15, grow: 7, seed: 1.4, day: "#e5b78a", dark: "#5c321d" }].map(({ z, rise, grow, seed, day, dark }, i) => {
    const n = 90;
    const line = (u: number) => rise + grow * Math.min(1.6, Math.abs(u) * 2.4) + Math.sin(u * 13 + seed) * 2.8 + Math.sin(u * 31 + seed * 2) * 1;
    const [pos, col]: number[][] = [[], []];
    for (let k = 0; k < n; k++) {
      const [a, b] = [(k / n) * 2 - 1, ((k + 1) / n) * 2 - 1];
      const at = (u: number, y: number, alpha: number) => { pos.push(u * 330, y, 0); col.push(1, 1, 1, alpha); };
      for (const [y0, y1, a0, a1] of [[-34, 0, 0, 0.55], [0, null, 0.55, 1]] as const) { at(a, y0, a0); at(b, y0, a0); at(b, y1 ?? line(b), a1); at(a, y0, a0); at(b, y1 ?? line(b), a1); at(a, y1 ?? line(a), a1); }
    }
    const made = keep(new THREE.BufferGeometry());
    made.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    made.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
    const ink = keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, fog: false, depthWrite: false }));
    const mesh = new THREE.Mesh(made, ink);
    mesh.position.z = z;
    mesh.renderOrder = -3 + i;
    whole.add(mesh);
    return { ink, day: new THREE.Color(day), dark: new THREE.Color(dark) };
  });
  const rear = new Model();
  for (const s of [-1, 1]) for (const [x, z, h] of [[40, -33, 15], [58, -33, 19], [66, -33, 13], [88, -33, 17]]) look.green(rear, s * x * (1 + 0.05 * rear.roll()), z, h);
  look.behind?.(rear, towers as Standing[], high);
  for (const run of place.bridges) bridge(rear, run);
  const behind = solid(rear, 14, -2);
  whole.add(behind);
  await pause();

  function bridge(m: Model, run: Run) {
    const z = -19;
    const ends = [[X(run.x) - 2, Y(run.y)], [X(run.toX) + 2, Y(run.toY)]].map(([x, y]) => back(x, y, z));
    const [[x0, y0], [x1, y1]] = ends;
    if (Math.abs(y1 - y0) > 0.4) return climb(m, x0, y0, x1, y1, z - 2.4, z, 1.2);
    const n = Math.max(2, Math.round((x1 - x0) / 4.4));
    const a = (x1 - x0) / n;
    const r = a / 2 - 0.5;
    const holes = Array.from({ length: n }, (_, i): Loop => { const c = x0 + (i + 0.5) * a; return [[c - r, y0 - 5, 1], [c + r, y0 - 5, 1], [c + r, y0 - 1.6 - r, 1], [c + r * 0.72, y0 - 1.6 - r * 0.3], [c, y0 - 1.6], [c - r * 0.72, y0 - 1.6 - r * 0.3], [c - r, y0 - 1.6 - r, 1]]; });
    m.card([box(x0, y0 - 5.6, x1, y0)], z, "sand", holes, 2);
    m.box(x0, x1, y0, y0 + 0.5, z - 1, z + 2.2, "cream");
    m.box(x0, x1, y0 + 0.5, y0 + 0.75, z, z + 2.3, "red");
  }
  /** Steps from one point up or down to another. A thread of the ribbon runs along their edge. */
  function climb(m: Model, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, thick = 1.5) {
    if (x0 > x1) [x0, y0, x1, y1] = [x1, y1, x0, y0];
    if (Math.abs(y1 - y0) < 0.3) {
      m.card([[[x0, y0 - 2.6, 1], [(x0 + x1) / 2 - 1, y0 - 1], [(x0 + x1) / 2 + 1, y0 - 1], [x1, y0 - 2.6, 1], [x1, y0, 1], [x0, y0, 1]]], z0, "sand", undefined, (z1 - z0) / 0.85);
      return m.box(x0, x1, y0 - 0.1, y0 + 0.2, z0, z1 + 0.25, "red");
    }
    const n = Math.max(4, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 0.95));
    const [w, h] = [(x1 - x0) / n, (y1 - y0) / n];
    for (let i = 0; i < n; i++) {
      const y = y0 + h * (h > 0 ? i + 1 : i);
      const low = y - Math.abs(h) - thick;
      m.box(x0 + i * w, x0 + (i + 1) * w, low, y, z0, z1, "cream");
      m.box(x0 + i * w - 0.02, x0 + (i + 1) * w + 0.02, y - 0.02, y + 0.2, z0 + 0.4, z1 + 0.12, "red");
    }
  }

  // The towers. Each is a front with a hole for every idea and a niche behind it, folded round a body.
  const groups: { group: THREE.Group; x: number; foot: number }[] = [];
  const panes: { lit: ReturnType<typeof patches> }[] = [];
  const when = (room: number) => (room / Math.max(1, total)) * LIGHT.spread;
  const holeOf = (x: number, sill: number) => nearWindow(look.head, x, sill);
  for (const t of towers) {
    const m = new Model();
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    const inward = Math.min(t.index, count - 1 - t.index);
    const wall = look.walls[t.index % look.walls.length];
    const [x0, x1] = [t.x - 8.8, t.x + 8.8];
    const own = place.stairs.filter((s) => s.tower === t.index);
    const slots = own.map(({ low, high: up, side }) => ({ low, up, x: t.x + side * 7.4, y0: t.sills[low], y1: t.sills[up] - 1.4 }));
    const slot = ({ x, y0, y1 }: (typeof slots)[number]): Loop => [[x - 1.15, y0, 1], [x + 1.15, y0, 1], [x + 1.15, y1 - 1.1, 1], [x + 0.8, y1 - 0.3], [x, y1], [x - 0.8, y1 - 0.3], [x - 1.15, y1 - 1.1, 1]];
    m.card([box(x0, t.foot, x1, t.top)], -1, wall, [...t.sills.map((y) => holeOf(t.x, y)), ...slots.map(slot)], 1 / 0.85);
    await pause();
    m.box(x0, x1, t.foot, t.top, -BACK, -NICHE, wall);
    m.box(x0, x0 + 0.6, t.foot, t.top, -NICHE, -1, wall);
    m.box(x1 - 0.6, x1, t.foot, t.top, -NICHE, -1, wall);
    m.box(x0 - 0.8, x1 + 0.8, t.foot, t.foot + 2.2, -BACK - 0.6, 1.3, wall === "cream" || wall === "sand" ? "straw" : "umber");
    m.box(x0 - 0.4, x1 + 0.4, t.foot + 2.2, t.foot + 2.8, -BACK, 0.8, look.trim);
    t.sills.forEach((y, floor) => {
      m.card([nearWindow(look.head, t.x, y, 0.75)], 0, look.trim, [holeOf(t.x, y)], 0.62);
      m.box(t.x - 6.5, t.x + 6.5, y - 0.95, y, -1, 2.3, look.trim);
      m.box(t.x - 5.8, t.x + 5.8, y - 1.5, y - 0.95, 0, 1.3, look.trim === "cream" ? "straw" : "cream");
      if (floor) m.box(x0 - 0.3, x1 + 0.3, y - 4.4, y - 3.8, -1, 0.7, look.trim);
    });
    for (const x of [x0, x1]) if (!slots.some((s) => Math.sign(s.x - t.x) === Math.sign(x - t.x))) m.box(x - 0.35, x + 0.35, t.foot, t.top - 1.6, -BACK, 0.35, look.trim);
    for (const { x, y0, y1 } of slots) {
      const runs = 2 * Math.max(1, Math.round((y1 - y0) / 5));
      for (let i = 0; i < runs; i++) {
        const [a, b] = i % 2 ? [x + 1, x - 1] : [x - 1, x + 1];
        const [ya, yb] = [y0 + ((y1 - 1 - y0) * i) / runs, y0 + ((y1 - 1 - y0) * (i + 1)) / runs];
        climb(m, a, ya, b, yb, -2.2, -0.4, 0.5);
      }
    }
    await pause();
    m.at(t.x, t.top, -BACK / 2, () => look.roof(m, { index: t.index, count, wall: t.top - t.foot, main: t.index === main, out: t.x < 0 || (t.x === 0 && inward % 2 === 0) ? -1 : 1 }));
    // Heights are counted from the foot, so that it can stand up from there.
    const body = solid(m, 16, t.foot);
    group.add(body);
    await pause();

    const glass: Patch[] = t.sills.flatMap((y, i): Patch[] => {
      const room = starts[t.index] + i;
      const [l, r, b, u, z] = [t.x - NEAR.w / 2 - 0.05, t.x + NEAR.w / 2 + 0.05, y - 0.05, y + NEAR.h + 0.3, -NICHE + 0.05];
      return [
        { p: upright(t.x, (b + u) / 2, z, (r - l) / 2, (u - b) / 2), room, share: 1 },
        { p: [l, b, -1, l, b, z, l, u, z, l, u, -1], room, share: 0.86, uv: [[0, 0.1], [0.1, 0.2], [0.1, 0.8], [0, 0.9]] },
        { p: [r, b, z, r, b, -1, r, u, -1, r, u, z], room, share: 0.86, uv: [[0.9, 0.2], [1, 0.1], [1, 0.9], [0.9, 0.8]] },
        { p: [l, b, 0, r, b, 0, r, b, z, l, b, z], room, share: 1, uv: [[0.1, 0], [0.9, 0], [0.8, 0.14], [0.2, 0.14]] },
        { p: [l, u, z, r, u, z, r, u, -1, l, u, -1], room, share: 0.7, uv: [[0.2, 0.86], [0.8, 0.86], [0.9, 1], [0.1, 1]] },
      ];
    });
    // The stair behind the wall is lit once both of the ideas it joins are.
    for (const { x, y0, y1, low, up } of slots) glass.push({ p: upright(x, (y0 + y1) / 2, -2.6, 1.3, (y1 - y0) / 2), room: starts[t.index] + low, also: starts[t.index] + up, share: 0.6, uv: [[0.86, 0.3], [0.94, 0.3], [0.94, 0.5], [0.86, 0.5]] });
    const halo: Patch[] = t.sills.flatMap((y, i): Patch[] => {
      const room = starts[t.index] + i;
      return [
        { p: upright(t.x, y + NEAR.h * 0.44, 2.6, 17, 16), room, share: 0.42 },
        ...(i ? [] : [{ p: flat(t.x, t.foot + 0.3, 7, 17, 11), room, share: 0.42 }]),
      ];
    });
    const lit = [patches(glass, rooms.map((r) => r.light), when), patches(halo, rooms.map((r) => r.light), when)];
    lit.forEach((one, i) => { const mesh = new THREE.Mesh(keep(one.geometry), i ? haloInk : paneInk); mesh.renderOrder = i ? 5 : 0; group.add(mesh); panes.push({ lit: one }); });
    whole.add(group);
    groups.push({ group, x: t.x, foot: t.foot });
    await pause();
  }

  const between = new Model();
  for (const run of place.flights) climb(between, X(run.x), Y(run.y), X(run.toX), Y(run.toY), -9, -5.6);
  const ways = place.flights.length ? solid(between, 1, -50) : null;
  if (ways) whole.add(ways);

  // Shutters where the line has not been read yet, and bars where nobody has put anything.
  const fittings = new THREE.Mesh(new THREE.BufferGeometry(), paper);
  fittings.castShadow = fittings.receiveShadow = true;
  whole.add(fittings);
  let stale = true;
  const fit = () => {
    const m = new Model();
    for (const t of towers) t.sills.forEach((y, i) => {
      const { look: kind } = rooms[starts[t.index] + i] ?? { look: "shut" };
      const h = NEAR.h;
      if (kind === "bare") {
        m.box(t.x - 0.22, t.x + 0.22, y, y + h, -1.6, -1.1, "umber");
        for (const up of [0.36, 0.68]) m.box(t.x - NEAR.w / 2, t.x + NEAR.w / 2, y + h * up, y + h * up + 0.36, -1.6, -1.1, "umber");
      } else if (kind === "shut") for (const s of [-1, 1]) {
        const [a, b] = s < 0 ? [t.x - NEAR.w / 2 - 0.1, t.x - 0.12] : [t.x + 0.12, t.x + NEAR.w / 2 + 0.1];
        m.box(a, b, y, y + h + 0.3, -2, -1.15, "clay");
        for (let k = 0; k < 7; k++) m.box(a + 0.7, b - 0.7, y + 0.9 + k * 1.36, y + 1.7 + k * 1.36, -1.2, -0.9, "straw");
      }
    });
    fittings.geometry.dispose();
    fittings.geometry = m.geometry(-50, 1);
    stale = true;
  };
  fit();
  owned.push({ dispose: () => fittings.geometry.dispose() });
  await pause();

  // The same sky as over the city. On a wide screen its two upper corners are kept clear, because words stand there.
  const radius = tall ? 40 : clamp(high * 0.46, 30, 44);
  const { sky, light: lightMoon } = moon(keep, grain, radius * 1.8);
  const [, moonY] = back(0, high * 0.8, -74);
  whole.add(sky);
  const clouds = new THREE.Group();
  const cloudInk = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: grain, fog: false }));
  for (const [x, y, z, long, flip] of [[-0.88, 0.55, -62, 0.4, 1], [-0.54, 0.99, -66, 0.18, -1], [0.88, 0.53, -62, 0.42, -1], [0.55, 0.92, -66, 0.18, 1]] as const) {
    const m = new Model();
    cloud(m, long * Math.min(sight, 105), flip);
    const mesh = new THREE.Mesh(keep(m.geometry(-1e4)), cloudInk);
    const [px, py] = back(x * sight, y * high, z);
    mesh.position.set(px, py, z);
    clouds.add(mesh);
  }
  // On a narrower screen the words need the whole sky beside the towers.
  if (!tall && !small && sight / high > 1.55) whole.add(clouds);
  const cut = new Model();
  for (const [x, y, r] of STARS) { const [px, py] = back(x * sight * (tall ? 0.5 : 0.44), (tall ? 0.7 + y * 0.62 : 0.36 + y * 0.8) * high, -70); if (Math.hypot(px, py - moonY) > radius * 1.95 && (tall || Math.abs(x) < 1.4)) cut.card([star(px, py, r * 1.25, x * 9)], 0, "cream", undefined, 0.4); }
  const starInk = keep(new THREE.MeshBasicMaterial({ color: "#c79a72", transparent: true, opacity: 0, fog: false }));
  const stars = new THREE.Mesh(keep(cut.geometry(-1e4)), starInk);
  stars.position.z = -76;
  whole.add(stars);
  await pause();

  const lights = daylight(scene);
  const { key, rim, fog } = lights;
  key.shadow.mapSize.setScalar(small ? 1024 : tall ? 2048 : 4096);
  const reach = Math.max(half + 40, high * 0.75);
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 40, far: 900 });
  key.position.set(-190, 250, 330);
  key.target.position.set(0, high * 0.45, 0);
  rim.position.set(60, 190, -240);
  // Lamplight that climbs the walls, one for each tower.
  const lamps = towers.map((t) => {
    const lamp = new THREE.PointLight("#ffbf90", 0, 90, 1);
    lamp.position.set(t.x * 0.96, t.foot + (t.top - t.foot) * 0.36, 27);
    scene.add(lamp);
    return { lamp, from: starts[t.index], n: t.sills.length };
  });

  let night = tools.night;
  let clock = 1e3;
  let touched = -1;
  let shot: { stage: Stage; shot: Shot } | null = null;
  const at = { x: 0, y: 0 };
  const m4 = new THREE.Matrix4();
  const pose = (seconds: number) => {
    const up = (i: number) => stand((seconds - i * (RISE.spread / Math.max(1, count + 1))) / RISE.each);
    groups.forEach(({ group, foot }, i) => {
      const u = up(i + 1);
      group.visible = u > 0.001;
      group.matrix.makeTranslation(0, foot, 0).multiply(m4.makeRotationX(-(1 - u) * 1.45)).multiply(m4.makeScale(1, mix(0.4, 1, Math.min(1, u)), 1)).multiply(m4.makeTranslation(0, -foot, 0));
    });
    const all = stand(seconds / RISE.each);
    behind.matrix.makeScale(1, Math.max(0.001, all), 1);
    const later = seconds > RISE.spread + RISE.each * 0.8;
    fittings.visible = later;
    if (ways) ways.visible = later;
    // It grows as it climbs, so that nothing of it is seen under the book.
    const moonUp = glide(seconds / 1.3);
    sky.position.set(0, moonY * moonUp, -74);
    sky.scale.setScalar(Math.max(0.001, moonUp));
    clouds.children.forEach((one, i) => one.scale.setScalar(Math.max(0.001, glide((seconds - 0.3 - i * 0.05) / 1.1))));
    uniforms.uClock.value = seconds - LIGHT.from;
  };
  pose(clock);

  const view = ({ pull, dx, dy }: Away) => {
    if (!shot) return;
    const { stage, shot: { x, y } } = shot;
    const zoom = shot.shot.zoom * pull;
    const away = EYE / zoom;
    const close = clamp((zoom - 1) / 1.6, 0, 1);
    const per = 1 / (zoom * stage.unit * 10);
    const [cx, cy] = [X(x), Y(y)];
    const sway = 9 * (1 - close) + 1.4 * close;
    const ex = cx + at.x * sway;
    const ey = mix(Math.min(level, cy + stage.h * 0.44 * per), cy, close) - at.y * sway * 0.5;
    const near = away * 0.04;
    const k = near / away;
    const [left, top] = [cx - (stage.w / 2 + dx) * per, cy + (stage.h * 0.44 + dy) * per];
    front.matrix.makeScale(1, Math.max(0.001, 1 - smooth((zoom - 2) / 0.8)), 1);
    front.visible = zoom < 2.8;
    camera.position.set(ex, ey, away);
    camera.updateMatrixWorld();
    camera.projectionMatrix.makePerspective((left - ex) * k, (left + stage.w * per - ex) * k, (top - ey) * k, (top - stage.h * per - ey) * k, near, 1400, camera.coordinateSystem);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    fog.near = away + 6;
    fog.far = away + mix(230, 150, night);
  };

  const parts: THREE.Object3D[] = [ground, front, behind, ...groups.map((g) => g.group), sky, clouds, stars, fittings, ...(ways ? [ways] : [])];
  const chores = parts.map((part) => () => {
    const seen = parts.map((p) => p.visible);
    parts.forEach((p) => { p.visible = p === part; });
    gl.setScissor(0, 0, 1, 1);
    gl.setScissorTest(true);
    gl.render(scene, camera);
    gl.setScissorTest(false);
    parts.forEach((p, i) => { p.visible = seen[i]; });
  });
  const inside: Inside = {
    key: spec.key, chores,
    aim(stage, next) { shot = { stage, shot: next }; view(HERE); },
    dress(next) {
      const changed = next.some((r, i) => r.look !== rooms[i]?.look);
      rooms = next;
      for (const { lit } of panes) lit.relight(rooms.map((r) => r.light));
      if (changed) fit();
    },
    touch(room) { touched = room ?? -1; },
    rise() { if (!quiet) { clock = 0; pose(0); } },
    stands: () => clock > LIGHT.from,
    step(dt, goal, lean, from = HERE) {
      let moving = false;
      if (clock < 900) {
        clock += dt;
        const done = clock > LIGHT.from + LIGHT.spread + 0.3;
        if (done) clock = 1e3; else moving = true;
        pose(clock);
        stale = true;
      }
      night = goal;
      const ease = quiet ? 1 : Math.min(1, dt * 3.2);
      at.x += (lean.x - at.x) * ease;
      at.y += (lean.y - at.y) * ease;
      if (Math.abs(lean.x - at.x) + Math.abs(lean.y - at.y) > 0.002) moving = true;
      lights.set(night, uniforms);
      lightMoon(night);
      for (const { ink, day, dark } of ridges) ink.color.lerpColors(day, dark, night);
      starInk.opacity = night;
      stars.visible = night > 0.01;
      uniforms.uTouch.value = touched;
      const on = clamp((clock - LIGHT.from) / LIGHT.spread, 0, 1);
      for (const { lamp, from, n } of lamps) lamp.intensity = night * on * 17 * (rooms.slice(from, from + n).reduce((sum, r) => sum + r.light, 0) / Math.max(1, n));
      view(from);
      return moving;
    },
    draw() {
      if (!shot) return;
      if (stale) { gl.shadowMap.needsUpdate = true; stale = false; }
      gl.render(scene, camera);
    },
    dispose() { owned.forEach((o) => o.dispose()); key.shadow.map?.dispose(); },
  };

  inside.step(0, night, at);
  for (const part of [ground, ...groups.map((g) => g.group), ...whole.children]) { gl.compile(part, camera, scene); await pause(); }
  await gl.compileAsync(scene, camera);
  await pause(true);
  return inside;
}
