import * as THREE from "three";
import { bindBookSteps } from "../stage/book";
import type { Loop, TintName } from "../stage/cut";
import { paperGrain, softSpot, type Palette } from "../stage/paper";
import { arrange, type Plan } from "./arrange";
import { districtOf, partsOf } from "./districts";
import { cloud, disc, star } from "./kit";
import { foreground, frontOf, ground, range, type Step } from "./land";
import { Model, type Pane } from "./solids";

/** What one window shows: nothing yet, a low lamp, or a bright one. */
export interface CityBook { bookId: string; rooms: number[]; light: number[] }
export interface Box { left: number; top: number; width: number; height: number }
export interface City {
  /** The book opens, the city stands up, and the windows light. Settles at once when things should keep still. */
  open(): void;
  lamp(on: boolean): void;
  /** Lamps have been lit or have gone out. light: one list for each book, in the order they were given. */
  relight(light: number[][]): void;
  /** Goes to one book, or back to the whole city. Resolves when it has arrived. */
  visit(index: number | null): Promise<void>;
  /** The one under the hand glows a little more. */
  touch(index: number | null): void;
  dispose(): void;
}
export interface Setup {
  books: CityBook[]; title: string;
  /** Up to two whole sentences to print on the open pages, one on each. */
  print: string[];
  night: boolean; quiet: boolean;
  /** Space kept free at the foot of the screen for the words, in pixels. */
  foot: number;
  /** Where every book can be pressed, whenever that has changed. */
  onPlace(boxes: Box[]): void;
  signal: AbortSignal;
}

const FOV = 24;
/** How far down the eye looks. A phone is close to the foot of the hill, so there it looks more straight ahead. */
const pitchOf = (tall: boolean) => (tall ? 0.13 : 0.2);
const SLICE = 7;
const wait = () => new Promise<void>((done) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); done(); }; c.port2.postMessage(0); });
const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
const smooth = (t: number) => { const v = clamp(t, 0, 1); return v * v * (3 - 2 * v); };
const glide = (t: number) => { const v = clamp(t, 0, 1); return v < 0.5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2; };
/** Card that stands up goes a little too far, and comes back. */
const stand = (t: number) => { const v = clamp(t, 0, 1) - 1; return 1 + 2.1 * v ** 3 + 1.1 * v ** 2; };

/** The opening, in seconds. */
const BOOK = 1.05;
const RISE = { from: 0.62, each: 0.72, spread: 0.75 };
const LIGHT = { from: 1.55, spread: 0.8, each: 0.16 };
export const OPENING = 2.5;

const BOOK_PAPERS: Partial<Record<TintName, string>> = { sheet: "#fdf3e2", l1: "#f8e6d0", l2: "#ecd0b0", l3: "#c08a63", l4: "#6d3420", l5: "#33190f" };

const VERTEX = /* glsl */ `
attribute float aLit; attribute float aAt; attribute float aBook;
uniform float uClock; uniform float uTouch; varying vec2 vUv; varying float vLit; varying float vOn;
void main() {
  vUv = uv; vLit = aLit * smoothstep(aAt, aAt + ${LIGHT.each.toFixed(2)}, uClock); vOn = abs(aBook - uTouch) < 0.5 ? 1.0 : 0.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const PANE = /* glsl */ `
uniform float uNight; uniform vec3 uDark; uniform vec3 uDay; uniform vec3 uDayRim; uniform vec3 uCore; uniform vec3 uWarm; uniform vec3 uRim; varying vec2 vUv; varying float vLit; varying float vOn;
void main() {
  vec2 p = (vUv - vec2(0.5, 0.36)) * vec2(1.5, 1.05);
  float d = length(p);
  vec3 fire = mix(mix(uCore, uWarm, smoothstep(0.05, 0.42, d)), uRim, smoothstep(0.36, 0.95, d));
  vec3 lit = mix(mix(uDay, uDayRim, smoothstep(0.1, 0.8, d)), fire, uNight);
  // A dark window has a faint warm edge: the room is there, and waits.
  vec2 q = abs(vUv - 0.5) * 2.0;
  vec3 waits = uDark * (0.75 + 1.9 * pow(max(q.x, q.y), 3.0) + 0.5 * vUv.y);
  gl_FragColor = vec4(mix(waits, lit * (1.0 + 0.25 * vOn), vLit), 1.0);
  #include <colorspace_fragment>
}`;
const HALO = /* glsl */ `
uniform float uNight; uniform vec3 uGlow; varying vec2 vUv; varying float vLit; varying float vOn;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = pow(max(0.0, 1.0 - d), 2.1) * vLit * uNight * (1.0 + 0.5 * vOn);
  gl_FragColor = vec4(uGlow * a, a);
}`;

interface Lit { geometry: THREE.BufferGeometry; relight(light: number[]): void }
/** The windows of one book: what is seen in the holes, and the light they throw on the paper round them. */
function windows(panes: Pane[], light: number[], index: number, when: (room: number) => number) {
  const build = (quads: { p: number[]; room: number; share: number }[]): Lit => {
    const made = new THREE.BufferGeometry();
    const n = quads.length;
    const [pos, uv, lit, at, own] = [new Float32Array(n * 18), new Float32Array(n * 12), new Float32Array(n * 6), new Float32Array(n * 6), new Float32Array(n * 6).fill(index)];
    const corner = [0, 1, 2, 0, 2, 3];
    const square = [[0, 0], [1, 0], [1, 1], [0, 1]];
    quads.forEach(({ p, room, share }, q) => corner.forEach((c, i) => {
      pos.set(p.slice(c * 3, c * 3 + 3), (q * 6 + i) * 3);
      uv.set(square[c], (q * 6 + i) * 2);
      lit[q * 6 + i] = (light[room] ?? 0) * share;
      at[q * 6 + i] = when(room);
    }));
    for (const [name, data, size] of [["position", pos, 3], ["uv", uv, 2], ["aLit", lit, 1], ["aAt", at, 1], ["aBook", own, 1]] as const) made.setAttribute(name, new THREE.BufferAttribute(data, size));
    return { geometry: made, relight(now) { quads.forEach(({ room, share }, q) => lit.fill((now[room] ?? 0) * share, q * 6, q * 6 + 6)); made.getAttribute("aLit").needsUpdate = true; } };
  };
  const upright = (x: number, y: number, z: number, w: number, h: number) => [x - w, y - h, z, x + w, y - h, z, x + w, y + h, z, x - w, y + h, z];
  const flat = (x: number, y: number, z: number, w: number, d: number) => [x - w, y, z + d, x + w, y, z + d, x + w, y, z - d, x - w, y, z - d];
  return {
    pane: build(panes.map((p) => ({ p: upright(p.x, p.y, p.z, p.w / 2, p.h / 2), room: p.room, share: 1 }))),
    halo: build(panes.flatMap((p) => [
      { p: upright(p.x, p.y - 0.2, p.z + 1.35, p.w * 2.1, p.h * 1.7), room: p.room, share: 0.54 },
      ...(p.y < 6 ? [{ p: flat(p.x, 0.3, p.z + 3.4, p.w * 2.2, 5), room: p.room, share: 0.5 }] : []),
    ])),
  };
}

export async function createCity(canvas: HTMLCanvasElement, setup: Setup): Promise<City> {
  const { books, quiet, signal } = setup;
  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T) => { owned.push(thing); return thing; };
  let gone = false;
  let start = performance.now();
  const pause = async () => {
    if (performance.now() - start >= SLICE) { await wait(); start = performance.now(); }
    if (gone || signal.aborted) throw new DOMException("Gone", "AbortError");
  };

  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  let stop = () => {};
  const dispose = () => {
    if (gone) return;
    gone = true;
    stop();
    owned.forEach((o) => o.dispose());
    gl.dispose();
  };
  signal.addEventListener("abort", dispose, { once: true });

  try {
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 2200);
    const box = canvas.getBoundingClientRect();
    const tall = box.width / box.height < 0.8;
    const PITCH = pitchOf(tall);
    const plan: Plan = arrange(books, tall);
    const { size } = plan;
    await pause();

    const grain = keep(paperGrain());
    const spot = keep(softSpot());
    await pause();
    const paper = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, map: grain, bumpMap: grain, bumpScale: 0.7 }));
    const uniforms = {
      uClock: { value: 0 }, uNight: { value: setup.night ? 1 : 0 }, uTouch: { value: -1 }, uDark: { value: new THREE.Color() }, uDay: { value: new THREE.Color("#ffd9a3") }, uDayRim: { value: new THREE.Color("#ef9450") },
      uCore: { value: new THREE.Color("#fff4dc") }, uWarm: { value: new THREE.Color("#ffc883") }, uRim: { value: new THREE.Color("#f07f35") }, uGlow: { value: new THREE.Color("#ffac74") },
    };
    const paneInk = keep(new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: PANE }));
    const haloInk = keep(new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: HALO, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));

    // The book.
    const palette: Palette = (tint) => {
      const one = (name: TintName) => new THREE.Color(BOOK_PAPERS[name] ?? "#8a3a20");
      return typeof tint === "string" ? one(tint) : one(tint[0]).lerp(one(tint[1]), tint[2]);
    };
    const binding = bindBookSteps({ title: setup.title, author: "", lang: "en", lines: [], cloth: "l4", emblem: [] }, palette, grain, owned);
    let step = binding.next();
    while (!step.done) { await pause(); step = binding.next(); }
    const book = step.value;
    const under = new THREE.Group();
    under.add(book.object);
    under.scale.set(plan.half / 100, 1.35 * Math.sqrt(size), plan.deep / 53);
    under.position.y = -0.05;
    scene.add(under);
    // The shade the book lies in. It is painted, so that it is softer than any shadow the light could throw.
    const shade = keep(new THREE.MeshBasicMaterial({ map: spot, color: "#4a1f0c", transparent: true, opacity: 0.5, depthWrite: false, fog: false }));
    const table = new THREE.Mesh(keep(new THREE.PlaneGeometry(plan.half * 3, plan.deep * 3.1).rotateX(-Math.PI / 2)), shade);
    table.position.set(plan.half * 0.04, -8.9 * under.scale.y, plan.deep * 0.12);
    scene.add(table);
    await pause();

    // One sentence on each page, in the space before the hill. The letters are drawn deep, because the page is seen from low down.
    const printed = new THREE.Group();
    const printInk = { opacity: 1 };
    const [shoreline, brink] = [frontOf(plan) * size, plan.deep];
    if (!tall) setup.print.slice(0, 2).forEach((line, i) => {
      const paint = document.createElement("canvas");
      [paint.width, paint.height] = [1536, 96];
      const ink = paint.getContext("2d")!;
      const font = getComputedStyle(document.body).getPropertyValue("--book");
      ink.font = `400 58px ${font}`;
      ink.font = `400 ${Math.min(58, (58 * 1500) / ink.measureText(line).width)}px ${font}`;
      ink.textAlign = "center";
      ink.fillStyle = "#a8693f";
      ink.fillText(line, 768, 66);
      const map = keep(new THREE.CanvasTexture(paint));
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 16;
      const wide = plan.half * 0.8;
      const sheet = new THREE.Mesh(keep(new THREE.PlaneGeometry(wide, (brink - shoreline) * 0.62).rotateX(-Math.PI / 2)), keep(new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 1, depthWrite: false })));
      sheet.position.set((i ? 1 : -1) * plan.half * 0.52, 0.12, shoreline + (brink - shoreline) * 0.54);
      sheet.receiveShadow = true;
      printed.add(sheet);
    });
    scene.add(printed);
    await pause();

    // The hill and the city on it.
    const whole = new THREE.Group();
    whole.scale.setScalar(size);
    scene.add(whole);
    const solid = (geometry: THREE.BufferGeometry) => {
      const mesh = new THREE.Mesh(keep(geometry), paper);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      return mesh;
    };
    const grounds: THREE.Mesh[] = [];
    const steps: Step[] = [];
    for (let i = 0; i < plan.rows.length; i++) {
      const mesh = solid(ground(plan, i, steps));
      grounds.push(mesh);
      whole.add(mesh);
      await pause();
    }
    const before = solid(foreground(plan));
    whole.add(before);
    await pause();

    // The way up is lit step by step, a little ahead of the houses beside it.
    plan.rows.forEach((_, i) => {
      const own = steps.filter((s) => s.row === i);
      const lights = windows(own.map((s) => ({ ...s, w: 2.6, h: 2.4, room: steps.indexOf(s) })), steps.map(() => 0.34), -9, (k) => (k / steps.length) * LIGHT.spread * 0.92 - 0.06);
      const mesh = new THREE.Mesh(keep(lights.halo.geometry), haloInk);
      mesh.renderOrder = 4;
      keep(lights.pane.geometry);
      grounds[i].add(mesh);
    });

    // The windows light from the gate up to the highest tower.
    const order = plan.slots.toSorted((a, b) => a.row - b.row || a.x - b.x);
    const total = books.reduce((sum, b) => sum + b.light.length, 0) || 1;
    const firsts = new Map<number, number>();
    let count = 0;
    for (const slot of order) { firsts.set(slot.index, count); count += books[slot.index].light.length; }
    const stands: { slot: (typeof order)[number]; group: THREE.Group; high: number; lights: ReturnType<typeof windows> }[] = [];
    for (const slot of order) {
      const one = books[slot.index];
      const model = new Model();
      districtOf(one.bookId).build(model, partsOf(one.rooms));
      await pause();
      const group = new THREE.Group();
      group.matrixAutoUpdate = false;
      const body = solid(model.geometry());
      body.geometry.computeBoundingBox();
      const lights = windows(model.panes, one.light, slot.index, (room) => ((firsts.get(slot.index)! + room) / total) * LIGHT.spread);
      const pane = new THREE.Mesh(keep(lights.pane.geometry), paneInk);
      const halo = new THREE.Mesh(keep(lights.halo.geometry), haloInk);
      halo.renderOrder = 5;
      group.add(body, pane, halo);
      whole.add(group);
      stands.push({ slot, group, high: body.geometry.boundingBox!.max.y, lights });
      await pause();
    }
    const top = Math.max(26, ...stands.map((s) => plan.rows[s.slot.row].y + s.high));

    // The moon, or the sun: rings of paper, one before the other.
    const sky = new THREE.Group();
    const wide = tall ? Math.min(46, top * 0.62) : Math.min(58, top * 0.46, top * 0.3 + 14);
    const RINGS = [["#f7dfbd", "#3b2015"], ["#f5d0a4", "#55301e"], ["#f3bd88", "#81492c"], ["#f0a76b", "#e3b083"]] as const;
    const rings = RINGS.map(([day, night], i) => {
      const m = new Model();
      m.card([disc(0, 0, wide * [1, 0.85, 0.7, 0.55][i]).map(([a, b]) => [a, b] as Loop[number])], 0, "cream");
      const ink = keep(new THREE.MeshBasicMaterial({ map: grain, fog: false }));
      const mesh = new THREE.Mesh(keep(m.geometry(-1e4)), ink);
      mesh.position.z = i * 1.6;
      sky.add(mesh);
      return { ink, day: new THREE.Color(day), night: new THREE.Color(night) };
    });
    const behind = plan.rows.at(-1)!.z - 24;
    whole.add(sky);
    // How far out the clouds and the stars go, counted from the middle. A small city still has a wide sky.
    const span = Math.max(plan.rows[0].half, wide * 1.7);
    // Paper clouds lie round the hill, some behind it and some before it.
    const clouds = new THREE.Group();
    const small = Math.min(1, 1.05 / size);
    const cloudInk = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: grain, fog: false }));
    for (const [share, up, z, long, flip] of tall ? [] : [[-0.78, 0.5, -44, 58, 1], [-1.34, 0.72, -60, 40, -1], [0.98, 0.6, -46, 62, -1], [1.42, 0.38, -56, 38, 1]] as const) {
      const m = new Model();
      cloud(m, long * small, flip);
      const mesh = new THREE.Mesh(keep(m.geometry(-1e4)), cloudInk);
      mesh.position.set(share * span, up * top, z + behind + 55);
      clouds.add(mesh);
    }
    whole.add(clouds);
    // One pale range of cut hills, a long way off. Its foot goes out into the air.
    const farInk = keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, fog: false, depthWrite: false }));
    const far = new THREE.Mesh(keep(range(top)), farInk);
    far.position.z = behind - 90;
    far.renderOrder = -2;
    whole.add(far);
    // Stars cut from paper, and pinholes with the light behind them.
    let seed = 11;
    const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const holes = Array.from({ length: 90 }, () => [(roll() - 0.5) * 520, 20 + roll() * 210, behind - 60 - roll() * 60]).filter(([x, y]) => Math.hypot(x, y - top + wide - 9) > wide * 1.12);
    const starInk = keep(new THREE.PointsMaterial({ map: spot, color: "#ffdcb4", size: 2.1, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    const stars = new THREE.Points(keep(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(holes.flat(), 3))), starInk);
    const cut = new Model();
    for (const [x, y, r] of [[-1.62, 0.93, 2.3], [-1.28, 0.7, 1.2], [-1.02, 1.02, 1.5], [-0.82, 0.83, 0.9], [-1.9, 0.6, 1.4], [1.7, 0.98, 1.5], [1.36, 0.84, 2.5], [1.02, 1.03, 1], [0.86, 0.9, 1.6], [1.92, 0.7, 1.1], [-0.72, 1.06, 1], [2.1, 0.88, 0.9]].filter(([x]) => !tall || Math.abs(x) < 1.8)) cut.card([star(x * span * (tall ? (plan.rows.length > 4 ? 0.55 : 0.48) : 0.86), y * (Math.max(top, tall ? 150 : 0) + 4), r * small, x * 9)], 0, "cream", undefined, 0.4);
    const paperStarInk = keep(new THREE.MeshBasicMaterial({ color: "#c79a72", transparent: true, opacity: 0, fog: false }));
    const paperStars = new THREE.Mesh(keep(cut.geometry(-1e4)), paperStarInk);
    paperStars.position.z = behind - 40;
    whole.add(stars, paperStars);
    await pause();

    // One soft key light, the light of the sky, a rim from behind, and lamplight that climbs the walls from every terrace.
    const fill = new THREE.HemisphereLight();
    const key = new THREE.DirectionalLight();
    const rim = new THREE.DirectionalLight();
    key.castShadow = true;
    key.shadow.mapSize.setScalar(tall ? 2048 : 4096);
    const reach = Math.max(plan.half, plan.top * 0.8) + 20;
    Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach * 0.8, near: 40, far: 900 });
    key.shadow.radius = 4;
    key.shadow.normalBias = 0.25;
    key.shadow.bias = -0.0005;
    key.position.set(-210, 300, 260);
    key.target.position.set(0, plan.top * 0.4, 0);
    rim.position.set(60, 190, -240);
    scene.add(fill, key, key.target, rim);
    const lamps = plan.rows.slice(0, 7).map((row, i) => {
      const own = plan.slots.filter((s) => s.row === i).flatMap((s) => books[s.index].light);
      const lamp = new THREE.PointLight("#ffbf90", 0, 120 * size, 1);
      lamp.position.set(row.stair * 0.4 * size, (row.y + 7) * size, (row.z + 30) * size);
      scene.add(lamp);
      return { lamp, share: own.reduce((a, b) => a + b, 0) / Math.max(1, own.length), row: i };
    });
    const fog = (scene.fog = new THREE.Fog("#000", 1, 2));

    // ---- Everything that changes.
    let clock = quiet ? 1e3 : -1;
    let night = setup.night ? 1 : 0;
    let nightGoal = night;
    let near = 0;
    let flight: { from: number; to: number; at: number; done: () => void } | null = null;
    let target: (typeof stands)[number] | null = null;
    let touch = -1;
    const lean = { x: 0, y: 0, atX: 0, atY: 0 };
    let settle = 0;
    let [w, h] = [box.width, box.height];
    let ratio = Math.min(devicePixelRatio, 2);

    const MOOD = {
      fill: [new THREE.Color("#fff6ea"), new THREE.Color("#7a5444"), 1.75, 0.85], under: [new THREE.Color("#dba47c"), new THREE.Color("#2a140c")],
      key: [new THREE.Color("#fff0da"), new THREE.Color("#ffd2ad"), 2.7, 0.8], rim: [new THREE.Color("#ffe2bf"), new THREE.Color("#e08a55"), 0.5, 1.5],
      far: [new THREE.Color("#efcda6"), new THREE.Color("#4b2919")],
      fog: [new THREE.Color("#f8e4c9"), new THREE.Color("#33190f")], dark: [new THREE.Color("#7d472e"), new THREE.Color("#4a2415")],
    } as const;

    const rest = { distance: 400, y: 50 };
    const centre = new THREE.Vector3();
    const aim = (look: THREE.Vector3, distance: number, yaw: number, pitch: number) => {
      camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(distance).add(look);
      camera.lookAt(look);
      camera.updateMatrixWorld();
    };
    const v = new THREE.Vector3();
    /** Finds the distance and the height at which all of it is seen, with air round it. */
    const fit = () => {
      const foot = plan.rows[0];
      const side = tall ? foot.half * size : plan.half + 4;
      const points = [[-side, tall ? 0 : -9, tall ? foot.z * size : plan.deep], [side, tall ? 0 : -9, tall ? foot.z * size : plan.deep], [0, -12, plan.deep + 1], [0, (top + 9) * size, (plan.rows.at(-1)!.z - 24) * size]];
      const air = { top: 0.045 * h, side: tall ? 6 : 0.035 * w, foot: setup.foot };
      for (let i = 0; i < 24; i++) {
        aim(centre.set(0, rest.y, 0), rest.distance, 0, PITCH);
        let [l, r, t, b] = [1, -1, -1, 1];
        for (const p of points) { v.set(p[0], p[1], p[2]).project(camera); l = Math.min(l, v.x); r = Math.max(r, v.x); t = Math.max(t, v.y); b = Math.min(b, v.y); }
        const [W, H] = [2 - (4 * air.side) / w, 2 - (2 * (air.top + air.foot)) / h];
        // On a phone a small city stands near the foot of the screen, with the open sky above it.
        const spare = tall ? Math.max(0, H - (t - b)) * 0.3 : 0;
        const middle = (air.foot - air.top) / h - spare;
        rest.y += ((t + b) / 2 - middle) * rest.distance * Math.tan((FOV * Math.PI) / 360) * 0.9;
        rest.distance *= mix(1, Math.max((r - l) / W, (t - b) / H), 0.85);
      }
    };
    const place = () => {
      aim(centre.set(0, rest.y, 0), rest.distance, 0, PITCH);
      const boxes: Box[] = books.map(() => ({ left: 0, top: 0, width: 0, height: 0 }));
      for (const { slot, high } of stands) {
        const row = plan.rows[slot.row];
        let [l, r, t, b] = [1e9, -1e9, 1e9, -1e9];
        for (const x of [slot.x - slot.wide / 2, slot.x + slot.wide / 2]) for (const y of [row.y, row.y + high]) {
          v.set(x, y, slot.z + 4).multiplyScalar(size).project(camera);
          const [px, py] = [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
          l = Math.min(l, px); r = Math.max(r, px); t = Math.min(t, py); b = Math.max(b, py);
        }
        boxes[slot.index] = { left: l, top: t, width: Math.max(44, r - l), height: Math.max(44, b - t) };
      }
      setup.onPlace(boxes);
    };

    const m4 = new THREE.Matrix4();
    const turn = new THREE.Matrix4();
    /** Puts every sheet where it is after so many seconds of the opening. */
    const pose = (seconds: number) => {
      const opened = smooth(seconds / BOOK);
      book.set(opened * Math.PI, null);
      const n = plan.rows.length;
      let y = 0;
      const ups = plan.rows.map((_, i) => clamp((seconds - RISE.from - (n === 1 ? 0 : ((n - 1 - i) / (n - 1)) * RISE.spread)) / RISE.each, 0, 1));
      plan.rows.forEach((row, i) => {
        const up = stand(ups[i]);
        y += row.rise * Math.max(0.001, up);
        grounds[i].matrix.makeScale(1, Math.max(0.001, up), 1).setPosition(0, y, 0);
        // A sheet that still lies flat is kept back, or it would show past the edge of a page that is still turning.
        grounds[i].visible = ups[i] > 0;
        for (const s of stands) if (s.slot.row === i) {
          s.group.visible = ups[i] > 0;
          s.group.matrix.makeTranslation(s.slot.x, y, s.slot.z).multiply(turn.makeRotationX(-(1 - up) * 1.45)).multiply(m4.makeScale(1, mix(0.4, 1, Math.min(1, up)), 1));
        }
      });
      const front = stand(clamp((seconds - RISE.from - RISE.spread - 0.08) / RISE.each, 0, 1));
      before.visible = front > 0.01;
      before.matrix.makeScale(1, Math.max(0.001, front), 1);
      const moon = glide((seconds - RISE.from) / 1.3);
      sky.position.set(0, mix(-wide * 0.4, Math.max(top + 9 - wide, tall ? top * 0.74 : 0), moon), behind);
      sky.visible = clouds.visible = seconds > RISE.from;
      clouds.children.forEach((one, i) => { const come = glide((seconds - RISE.from - 0.3 - i * 0.05) / 1.2); one.scale.setScalar(Math.max(0.001, come)); });
      uniforms.uClock.value = seconds - LIGHT.from;
      // The print is on the page, so it is seen only when the page lies open.
      printed.visible = seconds > BOOK * 0.86;
      printInk.opacity = smooth((seconds - BOOK * 0.86) / 0.35);
    };

    const frame = (dt: number): boolean => {
      let moving = false;
      if (clock >= 0 && clock < 900) {
        clock += dt;
        pose(Math.min(clock, OPENING + 0.2));
        gl.shadowMap.needsUpdate = true;
        if (clock > OPENING + 0.2) { clock = 1e3; canvas.dataset.settled = "true"; place(); } else moving = true;
      }
      if (Math.abs(nightGoal - night) > 0.002) { night += (nightGoal - night) * Math.min(1, dt * 5); moving = true; } else night = nightGoal;
      if (flight) {
        flight.at += dt;
        const t = clamp(flight.at / 1.25, 0, 1);
        near = mix(flight.from, flight.to, glide(t));
        if (t < 1) moving = true; else { const { done } = flight; flight = null; done(); }
      }
      const ease = Math.min(1, dt * 3.2);
      lean.atX += (lean.x - lean.atX) * ease;
      lean.atY += (lean.y - lean.atY) * ease;
      if (Math.abs(lean.x - lean.atX) + Math.abs(lean.y - lean.atY) > 0.002) moving = true;
      // After the city has stood up, the eye goes on closer for a while, ever more slowly.
      if (clock > 900 && settle < 1) { settle = quiet ? 1 : Math.min(1, settle + dt / 9); if (settle < 1) moving = true; }

      const opened = clock > 900 ? 1 : smooth(clock / 1.5);
      const on = clock > 900 ? 1 : smooth((clock - LIGHT.from) / LIGHT.spread);
      const drift = 1 - (1 - settle) ** 3;
      const free = 1 - near;
      const distance = rest.distance * mix(1.16, 1, opened) * mix(1.03, 1, drift);
      centre.set((1 - opened) * plan.half * 0.3, mix(rest.y * 0.45, rest.y, opened), 0);
      let [yaw, pitch] = [lean.atX * 0.075 * free, mix(0.62, PITCH, opened) - lean.atY * 0.03 * free];
      let far = distance;
      if (target && near > 0) {
        const row = plan.rows[target.slot.row];
        const goal = v.set(target.slot.x, row.y + target.high * 0.5, target.slot.z).multiplyScalar(size);
        const close = (Math.max(target.high * 1.5, (target.slot.wide * 1.25) / (w / h)) * size) / (2 * Math.tan((FOV * Math.PI) / 360));
        far = distance * (close / distance) ** near;
        const share = Math.abs(close - distance) < 1 ? near : (distance - far) / (distance - close);
        centre.lerp(goal, share);
        pitch = mix(pitch, 0.13, near);
        yaw = mix(yaw, 0, near);
      }
      aim(centre, far, yaw, pitch);

      for (const [light, tone] of [[fill, MOOD.fill], [key, MOOD.key], [rim, MOOD.rim]] as const) { light.color.lerpColors(tone[0], tone[1], night); light.intensity = mix(tone[2], tone[3], night); }
      fill.groundColor.lerpColors(MOOD.under[0], MOOD.under[1], night);
      fog.color.lerpColors(MOOD.fog[0], MOOD.fog[1], night);
      fog.near = far - 30 * size;
      fog.far = far + mix(230, 190, night) * size * mix(1, 0.6, near);
      uniforms.uDark.value.lerpColors(MOOD.dark[0], MOOD.dark[1], night);
      uniforms.uNight.value = night;
      uniforms.uTouch.value = touch;
      printed.children.forEach((sheet) => { ((sheet as THREE.Mesh).material as THREE.Material).opacity = printInk.opacity; });
      for (const { lamp, share, row } of lamps) lamp.intensity = night * on * share * [16, 24, 30, 34, 36, 36, 36][row] * size;
      starInk.opacity = night * opened * 0.85;
      paperStarInk.opacity = night * opened;
      stars.visible = paperStars.visible = starInk.opacity > 0.01;
      farInk.color.lerpColors(MOOD.far[0], MOOD.far[1], night);
      farInk.opacity = opened;
      rings.forEach(({ ink, day, night: dark }) => ink.color.lerpColors(day, dark, night));
      return moving;
    };

    let request = 0;
    let last = 0;
    let slow = 0;
    const resize = () => {
      const now = canvas.getBoundingClientRect();
      if (!now.width) return;
      [w, h] = [now.width, now.height];
      gl.setPixelRatio(ratio);
      gl.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      fit();
      if (clock > 900) place();
    };
    const loop = (now: number) => {
      const gap = (now - last) / 1000;
      last = now;
      // A machine that cannot keep up gets fewer pixels, never fewer frames.
      slow = gap > 0.024 && gap < 0.2 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 30 && ratio > 1) { ratio = Math.max(1, ratio - 0.35); slow = 0; gl.setPixelRatio(ratio); gl.setSize(w, h, false); }
      const moving = frame(clamp(gap, 0, 0.034));
      gl.render(scene, camera);
      request = moving && !document.hidden ? requestAnimationFrame(loop) : 0;
      canvas.dataset.still = String(!request);
    };
    const wake = () => { if (!request && !gone && !document.hidden) { last = performance.now(); request = requestAnimationFrame(loop); } };
    const point = (e: PointerEvent) => {
      if (e.pointerType === "touch" || quiet) return;
      lean.x = (e.clientX / innerWidth) * 2 - 1;
      lean.y = (e.clientY / innerHeight) * 2 - 1;
      wake();
    };
    const watch = new ResizeObserver(() => { resize(); wake(); });
    stop = () => {
      cancelAnimationFrame(request);
      watch.disconnect();
      removeEventListener("pointermove", point);
      document.removeEventListener("visibilitychange", wake);
      flight?.done();
    };

    // Everything is sent to the graphics card before it is shown, a piece at a time.
    resize();
    pose(quiet ? 1e3 : OPENING + 0.2);
    frame(0);
    for (const texture of [grain, spot, ...book.textures]) { gl.initTexture(texture); await pause(); }
    gl.shadowMap.autoUpdate = false;
    await gl.compileAsync(scene, camera);
    await pause();
    const parts = [...grounds, before, ...stands.map((s) => s.group), sky, under];
    for (const part of parts) part.visible = false;
    for (const part of parts) { part.visible = true; gl.render(scene, camera); await wait(); start = performance.now(); if (gone) throw new DOMException("Gone", "AbortError"); }
    gl.shadowMap.needsUpdate = true;
    pose(quiet ? 1e3 : 0);
    frame(0);
    gl.render(scene, camera);
    await pause();

    watch.observe(canvas);
    addEventListener("pointermove", point, { passive: true });
    document.addEventListener("visibilitychange", wake);
    if (quiet) place();

    return {
      open() { if (clock < 0) clock = 0; wake(); },
      lamp(on) { nightGoal = on ? 1 : 0; if (quiet) night = nightGoal; wake(); },
      relight(light) { for (const s of stands) for (const lit of [s.lights.pane, s.lights.halo]) lit.relight(light[s.slot.index] ?? []); wake(); },
      touch(index) { touch = index ?? -1; wake(); },
      visit(index) {
        const next = stands.find((s) => s.slot.index === index) ?? null;
        if (next) target = next;
        const to = next ? 1 : 0;
        flight?.done();
        flight = null;
        if (near === to) return Promise.resolve();
        if (quiet) { near = to; wake(); return Promise.resolve(); }
        return new Promise((done) => { flight = { from: near, to, at: 0, done }; wake(); });
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
