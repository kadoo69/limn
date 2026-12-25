import * as THREE from "three";
import { bindBookSteps } from "../stage/book";
import type { TintName } from "../stage/cut";
import { paperGrain, softSpot, type Palette } from "../stage/paper";
import { arrange, type Plan } from "./arrange";
import { districtOf, partsOf } from "./districts";
import { cloud, star } from "./kit";
import { foreground, frontOf, ground, range, type Step } from "./land";
import { buildInside, type Inside, type InsideSpec, type Near } from "./inside";
import { clamp, daylight, glide, inks, mix, MOOD, moon, slices, smooth, stand, STARS, windows, type Keep } from "./look";
import { Model } from "./solids";

/** What one window shows: nothing yet, a low lamp, or a bright one. */
export interface CityBook { bookId: string; rooms: number[]; light: number[] }
export interface Box { left: number; top: number; width: number; height: number }
export interface City {
  /** The book opens, the city stands up, and the windows light. Settles at once when things should keep still. */
  open(): void;
  /** For a reader whose address led to a book: they are in it from the start. It stands up by itself, and the city waits behind its gate. */
  startIn(index: number): void;
  lamp(on: boolean): void;
  /** Lamps have been lit or have gone out. light: one list for each book, in the order they were given. */
  relight(light: number[][]): void;
  /** Goes to one book, or back to the whole city. Resolves when it has arrived. */
  visit(index: number | null): Promise<void>;
  /** Stands one book up from close by, on the same screen. It is seen through the gate of its quarter, and then the gate is passed. */
  enter(spec: InsideSpec): Promise<Near>;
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
/** The opening, in seconds. */
const BOOK = 1.05;
const RISE = { from: 0.62, each: 0.72, spread: 0.75 };
const LIGHT = { from: 1.55, spread: 0.8 };
export const OPENING = 2.5;

const BOOK_PAPERS: Partial<Record<TintName, string>> = { sheet: "#fdf3e2", l1: "#f8e6d0", l2: "#ecd0b0", l3: "#c08a63", l4: "#6d3420", l5: "#33190f" };

/** The gate a reader goes through: an arch cut in four sheets of paper, that grows until it has passed the eye. */
function gateway(grain: THREE.Texture) {
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(thing: T) => { owned.push(thing); return thing; };
  const eye = new THREE.OrthographicCamera(0, 1, 0, 1, -10, 10);
  const line = (by: number) => {
    const s = new THREE.Shape();
    const [r, foot] = [0.5 * by, -0.5 * (by - 1)];
    s.moveTo(-r, foot); s.lineTo(r, foot); s.lineTo(r, 1); s.absarc(0, 1, r, 0, Math.PI, false); s.lineTo(-r, foot);
    return s;
  };
  const nothing = { transparent: false, depthTest: true, blending: THREE.NoBlending } as const;
  const hole = new THREE.Mesh(own(new THREE.ShapeGeometry(line(1), 48)), own(new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })));
  hole.position.z = 9;
  const wipe = new THREE.Mesh(own(new THREE.PlaneGeometry(2, 2)), own(new THREE.ShaderMaterial({ ...nothing, depthWrite: false, vertexShader: "void main() { gl_Position = vec4(position.xy, 0.5, 1.0); }", fragmentShader: "void main() { gl_FragColor = vec4(0.0); }" })));
  wipe.frustumCulled = false;
  wipe.renderOrder = 1;
  const cut = new THREE.Scene();
  cut.add(hole, wipe);
  const frame = new THREE.Scene();
  const SHEETS = [[1, 1.3, "#fdf1df", "#dcaa78"], [1.07, 1.44, "#efd0a8", "#a06440"], [1.17, 1.56, "#cd8a5f", "#663220"], [1.31, 1.52, "#ad5230", "#371a0f"]] as const;
  const sheets = SHEETS.map(([from, to, day, dark]) => {
    const s = line(to);
    s.holes.push(new THREE.Path(line(from).getPoints(48)));
    const ink = own(new THREE.MeshBasicMaterial({ map: grain, side: THREE.DoubleSide, depthTest: false, transparent: true }));
    const mesh = new THREE.Mesh(own(new THREE.ShapeGeometry(s, 48)), ink);
    frame.add(mesh);
    return { ink, day: new THREE.Color(day), dark: new THREE.Color(dark), mesh };
  });
  return {
    /** x and y: where on the screen the gate stands before anyone comes near. */
    set(w: number, h: number, x: number, y: number, t: number, night: number) {
      Object.assign(eye, { right: w, bottom: h });
      eye.updateProjectionMatrix();
      const [small, large] = [Math.max(6, h * 0.012), Math.max(w, h) * 1.7];
      const wide = small * (large / small) ** glide(t * 0.94 + 0.06);
      const share = (wide - small) / (large - small);
      const put = (mesh: THREE.Mesh, by = 1) => { mesh.position.set(mix(x, w / 2, share), mix(y, h * 1.25, share), mesh.position.z); mesh.scale.set(wide * by, -wide * by, 1); };
      put(hole);
      // The outer sheets are nearer to the eye, so they lie over the others and pass it first.
      sheets.forEach(({ ink, day, dark, mesh }, i) => { put(mesh, 1 + i * 0.05 * t); mesh.renderOrder = i; ink.color.lerpColors(day, dark, night); ink.opacity = Math.min(1, t * 9); });
      // The place behind the gate is as small as the gate at first. It has reached its size a little before the gate has passed.
      const full = h / 1.5;
      const fills = clamp((wide - small) / (full - small), 0, 1);
      const free = 1 - fills;
      return { pull: 0.9 * Math.min(1, wide / full) + 0.1 * smooth((wide - full) / (large * 0.8 - full)), dx: (hole.position.x - w / 2) * free, dy: (hole.position.y - wide * 0.75 - h * 0.47) * free };
    },
    /** Made ready while the city is built, so that the gate opens without a halt. */
    async ready(gl: THREE.WebGLRenderer) { await gl.compileAsync(cut, eye); await gl.compileAsync(frame, eye); },
    cut(gl: THREE.WebGLRenderer) { gl.render(cut, eye); },
    frame(gl: THREE.WebGLRenderer) { gl.render(frame, eye); },
    dispose() { owned.forEach((o) => o.dispose()); },
  };
}

export async function createCity(canvas: HTMLCanvasElement, setup: Setup): Promise<City> {
  const { books, quiet, signal } = setup;
  const owned: { dispose(): void }[] = [];
  const keep: Keep = (thing) => { owned.push(thing); return thing; };
  let gone = false;
  const pause = slices(signal, () => gone);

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
    const { paper, uniforms, paneInk, haloInk } = inks(keep, grain, setup.night);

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
      const [district, parts] = [districtOf(one.bookId), partsOf(one.rooms)];
      for (const piece of district.pieces?.(model, parts) ?? [() => district.build(model, parts)]) { piece(); await pause(); }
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

    const wide = tall ? Math.min(46, top * 0.62) : Math.min(58, top * 0.46, top * 0.3 + 14);
    const { sky, light: lightMoon } = moon(keep, grain, wide);
    const behind = plan.rows.at(-1)!.z - 24;
    whole.add(sky);
    // How far out the clouds and the stars go, counted from the middle. A small city still has a wide sky.
    const span = Math.max(plan.rows[0].half, wide * 1.7);
    // Paper clouds lie round the hill, some behind it and some before it.
    const clouds = new THREE.Group();
    const small = Math.min(1, 1.05 / size);
    const cloudInk = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: grain, fog: false }));
    for (const [share, up, z, long, flip] of tall ? [] : [[-0.78, 0.5, -44, 58, 1], [-1.34, 0.72, -48, 40, -1], [0.98, 0.6, -46, 62, -1], [1.42, 0.38, -48, 38, 1]] as const) {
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
    // It lies just before the moon, so that no ring cuts it off, and is drawn as small as if it were far behind.
    far.position.z = behind + 7;
    far.renderOrder = -2;
    whole.add(far);
    // Stars cut from paper, and pinholes with the light behind them.
    let seed = 11;
    const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const holes = Array.from({ length: 90 }, () => [(roll() - 0.5) * 520, 20 + roll() * 210, behind - 60 - roll() * 60]).filter(([x, y]) => Math.hypot(x, y - top + wide - 9) > wide * 1.12);
    const starInk = keep(new THREE.PointsMaterial({ map: spot, color: "#ffdcb4", size: 2.1, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    const stars = new THREE.Points(keep(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(holes.flat(), 3))), starInk);
    const cut = new Model();
    for (const [x, y, r] of STARS.filter(([x]) => !tall || Math.abs(x) < 1.8)) cut.card([star(x * span * (tall ? (plan.rows.length > 4 ? 0.55 : 0.48) : 0.86), y * (Math.max(top, tall ? 150 : 0) + 4), r * small, x * 9)], 0, "cream", undefined, 0.4);
    const paperStarInk = keep(new THREE.MeshBasicMaterial({ color: "#c79a72", transparent: true, opacity: 0, fog: false }));
    const paperStars = new THREE.Mesh(keep(cut.geometry(-1e4)), paperStarInk);
    paperStars.position.z = behind - 40;
    whole.add(stars, paperStars);
    await pause();

    // One soft key light, the light of the sky, a rim from behind, and lamplight that climbs the walls from every terrace.
    const lights = daylight(scene);
    const { key, rim, fog } = lights;
    key.shadow.mapSize.setScalar(tall ? 2048 : 4096);
    const reach = Math.max(plan.half, plan.top * 0.8) + 20;
    Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach * 0.8, near: 40, far: 900 });
    key.position.set(-210, 300, 260);
    key.target.position.set(0, plan.top * 0.4, 0);
    rim.position.set(60, 190, -240);
    const lamps = plan.rows.slice(0, 7).map((row, i) => {
      const own = plan.slots.filter((s) => s.row === i).flatMap((s) => books[s.index].light);
      const lamp = new THREE.PointLight("#ffbf90", 0, 120 * size, 1);
      lamp.position.set(row.stair * 0.4 * size, (row.y + 7) * size, (row.z + 30) * size);
      scene.add(lamp);
      return { lamp, share: own.reduce((a, b) => a + b, 0) / Math.max(1, own.length), row: i };
    });

    // ---- Everything that changes.
    let clock = quiet ? 1e3 : -1;
    let night = setup.night ? 1 : 0;
    let nightGoal = night;
    let near = 0;
    let flight: { from: number; to: number; at: number; done: () => void } | null = null;
    let target: (typeof stands)[number] | null = null;
    let touch = -1;
    // The book the reader goes into. door: how far its gate has been passed, from 0 to 1.
    let inside: Inside | null = null;
    let wanted: string | null = null;
    let building: { key: string; made: Promise<Inside> } | null = null;
    let visits = 0;
    let unneeded = false;
    let door = 0;
    /** The reader has not seen the city yet, so there is no gate to pass and nothing to show until the book is there. */
    let straight = false;
    let drawn = 0;
    let settled: (() => void)[] = [];
    const lean = { x: 0, y: 0, atX: 0, atY: 0 };
    let settle = 0;
    let [w, h] = [box.width, box.height];
    let ratio = Math.min(devicePixelRatio, 2);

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
      // The far hills keep the outline they would have a long way back.
      const eye = { y: (rest.y + Math.sin(PITCH) * rest.distance) / size, z: (Math.cos(PITCH) * rest.distance) / size };
      const share = (eye.z - far.position.z) / (eye.z - behind + 90);
      far.scale.setScalar(share);
      far.position.y = eye.y * (1 - share);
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
      const goal = target && near > 0.42 && flight?.to !== 0 && inside && !inside.chores.length ? 1 : flight?.to === 0 || near === 0 ? 0 : door;
      if (straight && goal === 1) { straight = false; door = 1; inside!.rise(); moving = true; }
      if (door !== goal) { door = quiet ? goal : clamp(door + (goal > door ? dt / 1.35 : -dt / 1.1), 0, 1); moving = true; }
      if (door === 1 && inside!.stands()) { settled.forEach((f) => f()); settled = []; }
      if (door === 0 && unneeded && inside) { inside.dispose(); inside = null; unneeded = false; }
      // On the way out the city is not left waiting behind the gate, and is not seen to move before it can be seen.
      if (flight && (flight.to === 1 || door < 0.75)) {
        flight.at += dt;
        const t = clamp(flight.at / 1.25, 0, 1);
        near = mix(flight.from, flight.to, glide(t));
        if (t < 1) moving = true; else { const { done } = flight; flight = null; done(); }
      }
      const ease = Math.min(1, dt * 3.2);
      lean.atX += (lean.x - lean.atX) * ease;
      lean.atY += (lean.y - lean.atY) * ease;
      if (Math.abs(lean.x - lean.atX) + Math.abs(lean.y - lean.atY) > 0.002) moving = true;
      // After the city has stood up, the eye goes on a little closer, ever more slowly, and rests.
      if (clock > 900 && settle < 1) { settle = quiet ? 1 : Math.min(1, settle + dt / 2.4); if (settle < 1) moving = true; }

      const opened = clock > 900 ? 1 : smooth(clock / 1.5);
      const on = clock > 900 ? 1 : smooth((clock - LIGHT.from) / LIGHT.spread);
      const drift = 1 - (1 - settle) ** 3;
      const free = 1 - near;
      const distance = rest.distance * mix(1.16, 1, opened) * mix(1.03, 1, drift);
      centre.set((1 - opened) * plan.half * 0.3, mix(rest.y * 0.45, rest.y, opened), 0);
      let [yaw, pitch] = [lean.atX * 0.075 * free, mix(0.62, PITCH, opened) - lean.atY * 0.03 * free];
      let reach = distance;
      if (target && near > 0) {
        const row = plan.rows[target.slot.row];
        const goal = v.set(target.slot.x, row.y + target.high * 0.5, target.slot.z).multiplyScalar(size);
        const close = (Math.max(target.high * 1.5, (target.slot.wide * 1.25) / (w / h)) * size) / (2 * Math.tan((FOV * Math.PI) / 360));
        reach = distance * (close / distance) ** near;
        const share = Math.abs(close - distance) < 1 ? near : (distance - reach) / (distance - close);
        centre.lerp(goal, share);
        pitch = mix(pitch, 0.13, near);
        yaw = mix(yaw, 0, near);
      }
      aim(centre, reach, yaw, pitch);

      lights.set(night, uniforms);
      fog.near = reach - 30 * size;
      fog.far = reach + mix(230, 190, night) * size * mix(1, 0.6, near);
      uniforms.uTouch.value = touch;
      printed.children.forEach((sheet) => { ((sheet as THREE.Mesh).material as THREE.Material).opacity = printInk.opacity; });
      for (const { lamp, share, row } of lamps) lamp.intensity = night * on * share * [16, 24, 30, 34, 36, 36, 36][row] * size;
      starInk.opacity = night * opened * 0.85;
      paperStarInk.opacity = night * opened;
      stars.visible = paperStars.visible = starInk.opacity > 0.01;
      farInk.color.lerpColors(MOOD.far[0], MOOD.far[1], night);
      farInk.opacity = opened;
      lightMoon(night);
      return moving;
    };

    let request = 0;
    let last = 0;
    let slow = 0;
    const resize = () => {
      const now = canvas.getBoundingClientRect();
      if (!now.width) return;
      [w, h] = [now.width, now.height];
      if (gl.getPixelRatio() !== ratio) gl.setPixelRatio(ratio);
      gl.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      fit();
      if (clock > 900) place();
    };
    const arch = keep(gateway(grain));
    /** Puts the gate before the quarter, as far open as it is now. */
    const passing = () => {
      const { slot } = target!;
      const foot = v.set(slot.x, plan.rows[slot.row].y, slot.z + 6).multiplyScalar(size).project(camera);
      return arch.set(w, h, ((foot.x + 1) / 2) * w, ((1 - foot.y) / 2) * h, door, night);
    };
    /** The city, the book inside the gate, or both at once. */
    const show = () => {
      if (straight) return gl.clear();
      if (!inside || door === 0) return gl.render(scene, camera);
      inside.draw();
      if (door === 1) return;
      gl.autoClear = false;
      gl.clearDepth();
      arch.cut(gl);
      gl.render(scene, camera);
      arch.frame(gl);
      gl.autoClear = true;
    };
    const loop = (now: number) => {
      const gap = (now - last) / 1000;
      last = now;
      // A machine that cannot keep up gets fewer pixels, never fewer frames.
      slow = gap > 0.024 && gap < 0.2 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 30 && ratio > 1) { ratio = Math.max(1, ratio - 0.35); slow = 0; if (gl.getPixelRatio() !== ratio) gl.setPixelRatio(ratio); gl.setSize(w, h, false); }
      const dt = clamp(gap, 0, 0.034);
      const chore = inside?.chores.shift();
      chore?.();
      let moving = frame(dt) || Boolean(chore);
      if (door > 0 && inside!.step(dt, night, lean, door < 1 ? passing() : undefined)) moving = true;
      if (door < 1 || performance.now() - drawn > 9) show();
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
      inside?.dispose();
    };

    // Everything is sent to the graphics card before it is shown, a piece at a time.
    resize();
    pose(quiet ? 1e3 : OPENING + 0.2);
    frame(0);
    for (const texture of [grain, spot, ...book.textures]) { gl.initTexture(texture); await pause(); }
    gl.shadowMap.autoUpdate = false;
    const parts = [...grounds, before, ...stands.map((s) => s.group), sky, under];
    for (const part of [grounds[0], ...stands.slice(0, 1).map((s) => s.group), ...whole.children, under]) { gl.compile(part, camera, scene); await pause(); }
    await gl.compileAsync(scene, camera);
    await pause(true);
    await arch.ready(gl);
    await pause(true);
    arch.set(w, h, 0, 0, 0.5, night);
    arch.cut(gl);
    arch.frame(gl);
    await pause(true);
    for (const part of parts) part.visible = false;
    for (const part of parts) { part.visible = true; gl.render(scene, camera); await pause(true); }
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
      startIn(index) {
        target = stands.find((s) => s.slot.index === index) ?? stands[0];
        [clock, settle, near] = [1e3, 1, 1];
        pose(clock);
        frame(0);
        gl.shadowMap.needsUpdate = true;
        gl.render(scene, camera);
        straight = true;
        show();
        canvas.dataset.settled = "true";
        place();
        wake();
      },
      lamp(on) { nightGoal = on ? 1 : 0; if (quiet) night = nightGoal; wake(); },
      relight(light) { for (const s of stands) for (const lit of [s.lights.pane, s.lights.halo]) lit.relight(light[s.slot.index] ?? []); wake(); },
      touch(index) { touch = index ?? -1; wake(); },
      visit(index) {
        const next = stands.find((s) => s.slot.index === index) ?? null;
        if (next) target = next;
        const to = next ? 1 : 0;
        if (!next) straight = false;
        flight?.done();
        flight = null;
        if (near === to) return Promise.resolve();
        if (quiet) { near = to; wake(); return Promise.resolve(); }
        return new Promise<void>((done) => { flight = { from: near, to, at: 0, done }; wake(); }).then(() => (to && wanted && near === 1 && door < 1 ? new Promise<void>((done) => { settled.push(done); }) : undefined));
      },
      async enter(spec) {
        const mine = ++visits;
        wanted = spec.key;
        unneeded = false;
        if (inside?.key !== spec.key) {
          if (building?.key !== spec.key) building = { key: spec.key, made: buildInside(spec, { gl, grain, night, quiet, pause: slices(signal, () => gone || wanted !== spec.key) }, tall) };
          const now = building;
          const made = await now.made.finally(() => { if (building === now) building = null; });
          if (gone) { made.dispose(); throw new DOMException("Gone", "AbortError"); }
          if (inside !== made) { inside?.dispose(); inside = made; }
        }
        const own = inside!;
        own.dress(spec.rooms);
        const there = new Promise<void>((done) => { settled.push(done); });
        wake();
        return {
          there,
          look(stage, shot) { own.aim(stage, shot); if (door === 1 && inside === own) { own.draw(); drawn = performance.now(); } wake(); },
          dress(rooms) { own.dress(rooms); wake(); },
          touch(room) { own.touch(room); wake(); },
          lamp() {},
          // Someone who came in after this one still needs it.
          leave() { if (visits === mine && inside === own) { unneeded = true; wanted = null; wake(); } },
        };
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
