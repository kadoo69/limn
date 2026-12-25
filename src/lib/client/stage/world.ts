import { animate, type AnimationPlaybackControls } from "motion";
import * as THREE from "three";
import { times, type Piece } from "./cut";
import { bindBookSteps, type Binding } from "./book";
import { foldLayer, foldStand, riseOf, type Pages } from "./fold";
import { cutAllSteps, cutLayerSteps, paperGrain, readPalette, softSpot, type Palette } from "./paper";
import type { Layer, Mood, PopUp, StageDef, StageState, Stand } from "./stageTypes";

export interface World {
  open(): Promise<void>;
  shut(): Promise<void>;
  show(state: StageState): Promise<void>;
  /** Who has the light. Null is the narrator, and the light opens out. */
  speaker(role: string | null): void;
  /** How loud the voice is now, 0 to 1. */
  level(value: number): void;
  /** Pauses ambient motion on mobile while idle, paused, or finished. */
  idle?(on: boolean): void;
  dispose(): void;
}

const FOV = 26;
const DUST = 70;
const SLICE_MS = 8;
const IDLE_TIMEOUT_MS = 250;
/** Warm light through the day. key and fill are light levels, fire is the glow from the page itself, low is how far the lamp drops. */
const MOODS: Record<Mood, { key: number; fill: number; lit: number; fire: number; low: number; tint: string }> = {
  dawn: { key: 2.45, fill: 1.9, lit: 1, fire: 0, low: 0.3, tint: "#ffecd8" },
  day: { key: 2.5, fill: 1.95, lit: 1, fire: 0, low: 0, tint: "#fff2e2" },
  gold: { key: 2.4, fill: 1.7, lit: 1.02, fire: 0.25, low: 0.5, tint: "#ffdfbf" },
  hearth: { key: 1.05, fill: 1.15, lit: 1.12, fire: 1, low: 0.75, tint: "#ffc594" },
  dusk: { key: 1.9, fill: 1.4, lit: 1.06, fire: 0.35, low: 0.6, tint: "#ffd6b0" },
};

/** A number that follows its goal like something with weight, without swinging past it. */
class Eased {
  private speed = 0;
  constructor(public value: number, private readonly stiff = 60) {}
  step(goal: number, dt: number) {
    const pull = (goal - this.value) * this.stiff - this.speed * 2 * Math.sqrt(this.stiff) * 0.92;
    this.speed += pull * dt;
    this.value += this.speed * dt;
    return this.value;
  }
  moving(goal: number) {
    return Math.abs(goal - this.value) > 0.001 || Math.abs(this.speed) > 0.001;
  }
}

interface BuiltLayer { left: THREE.Object3D; right: THREE.Object3D; z: number }
interface BuiltStand { def: Stand; object: THREE.Object3D; arm: THREE.Object3D | null; seats: THREE.Object3D[]; up: Eased; lift: Eased; swing: Eased }
interface BuiltPopUp { layers: BuiltLayer[]; stands: BuiltStand[] }
interface MeshPart { geometry: THREE.BufferGeometry; glowing: boolean }

type YieldScheduler = { yield?: () => Promise<void> };
type IdleDeadlineLike = { timeRemaining(): number; didTimeout: boolean };
type IdleHost = {
  requestIdleCallback?: (cb: (deadline: IdleDeadlineLike) => void, opts?: { timeout?: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};
interface WaitHandle { promise: Promise<number>; wake: () => void }

/** Gives the browser its turn to paint and answer input between work slices. */
function yieldTask(): Promise<void> {
  const s = (globalThis as { scheduler?: YieldScheduler }).scheduler;
  if (typeof s?.yield === "function") return s.yield();
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Waits for idle time between frames and returns how many ms can safely be spent. */
function waitIdle(): WaitHandle {
  let done = false;
  let cancel = () => {};
  let finish: (budget: number) => void = () => {};
  const promise = new Promise<number>((resolve) => {
    finish = (budget) => {
      if (done) return;
      done = true;
      cancel();
      resolve(budget);
    };
    const host = globalThis as IdleHost;
    if (typeof host.requestIdleCallback === "function") {
      const id = host.requestIdleCallback(
        (deadline) => {
          const left = deadline.timeRemaining();
          // Timed-out callbacks report 0ms left; allow one short slice so background pages never starve.
          finish(deadline.didTimeout ? SLICE_MS : left < 2 ? 0 : Math.min(SLICE_MS, left - 1));
        },
        { timeout: IDLE_TIMEOUT_MS },
      );
      cancel = () => host.cancelIdleCallback?.(id);
    } else {
      const id = setTimeout(() => finish(SLICE_MS), 16);
      cancel = () => clearTimeout(id);
    }
  });
  return { promise, wake: () => finish(SLICE_MS) };
}

const abortError = () => new DOMException("World build aborted", "AbortError");

const collectTargets = (root: THREE.Object3D, compiled: Set<string>): THREE.Object3D[] => {
  const targets: THREE.Object3D[] = [];
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Sprite)) return;
    const material = object.material as THREE.Material;
    const key = `${material.uuid}:${object.receiveShadow ? 1 : 0}`;
    if (compiled.has(key)) return;
    compiled.add(key);
    targets.push(object);
  });
  return targets;
};

interface CutKit {
  palette: Palette;
  paper: THREE.MeshStandardMaterial;
  lit: THREE.MeshBasicMaterial;
  haloMaterial: THREE.SpriteMaterial;
  owned: { dispose(): void }[];
}

function makeHalo(piece: Piece, material: THREE.SpriteMaterial): THREE.Sprite {
  const box = new THREE.Box2().setFromPoints(piece.cut.flat().map(([x, y]) => new THREE.Vector2(x, y)));
  const sprite = new THREE.Sprite(material);
  const [centre, span] = [box.getCenter(new THREE.Vector2()), box.getSize(new THREE.Vector2())];
  sprite.position.set(centre.x, centre.y, 9);
  sprite.scale.set(span.x * 2.5, span.y * 2.3, 1);
  return sprite;
}

function makeMesh(geometry: THREE.BufferGeometry, glowing: boolean, kit: CutKit): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, glowing ? kit.lit : kit.paper);
  mesh.castShadow = !glowing;
  mesh.receiveShadow = !glowing;
  return mesh;
}

function* cutParts(pieces: Piece[], kit: CutKit): Generator<void, MeshPart[]> {
  const parts: MeshPart[] = [];
  for (const glowing of [false, true]) {
    const matched = pieces.filter((p) => Boolean(p.lit) === glowing);
    if (matched.length === 0) continue;
    const geometry = yield* cutAllSteps(matched, kit.palette, !glowing);
    if (!geometry) continue;
    kit.owned.push(geometry);
    parts.push({ geometry, glowing });
  }
  return parts;
}

function groupOf(parts: MeshPart[], kit: CutKit): THREE.Group {
  const group = new THREE.Group();
  for (const part of parts) group.add(makeMesh(part.geometry, part.glowing, kit));
  group.matrixAutoUpdate = false;
  return group;
}

/** Card and lit paper as two meshes per wing, cut once and split at the fold and ground. */
function* buildLayerSteps(layer: Layer, kit: CutKit): Generator<void, BuiltLayer> {
  const left = new THREE.Group();
  const right = new THREE.Group();
  left.matrixAutoUpdate = false;
  right.matrixAutoUpdate = false;
  left.visible = false;
  right.visible = false;
  for (const glowing of [false, true]) {
    const matched = layer.pieces.filter((p) => Boolean(p.lit) === glowing);
    if (matched.length === 0) continue;
    const halves = yield* cutLayerSteps(matched, kit.palette, !glowing);
    if (halves.left) {
      kit.owned.push(halves.left);
      left.add(makeMesh(halves.left, glowing, kit));
    }
    if (halves.right) {
      kit.owned.push(halves.right);
      right.add(makeMesh(halves.right, glowing, kit));
    }
  }
  return { left, right, z: layer.z };
}

function* buildStandSteps(stand: Stand, kit: CutKit): Generator<void, BuiltStand> {
  const moving = stand.pieces.filter((p) => p.joint);
  const object = groupOf(yield* cutParts(stand.pieces.filter((p) => !p.joint), kit), kit);
  object.visible = false;
  for (const p of stand.pieces) if (p.lit) object.add(makeHalo(p, kit.haloMaterial));
  let arm: THREE.Object3D | null = null;
  if (stand.arm && moving.length > 0) {
    const [ax, ay] = stand.arm.at;
    const inner = groupOf(yield* cutParts(moving, kit), kit);
    inner.matrixAutoUpdate = true;
    inner.position.set(-ax, -ay, 0);
    arm = new THREE.Group();
    arm.position.set(ax, ay, 0);
    arm.add(inner);
    object.add(arm);
  }
  let seats: THREE.Object3D[] = [];
  if (stand.seats && stand.seats.count > 0) {
    // Cut one seat geometry and share it across every seat on the wheel.
    const shared = yield* cutParts(stand.seats.pieces, kit);
    seats = times(stand.seats.count, () => {
      const seat = groupOf(shared, kit);
      object.add(seat);
      return seat;
    });
  }
  return { def: stand, object, arm, seats, up: new Eased(0, 70), lift: new Eased(0, 50), swing: new Eased(0, 90) };
}

function* buildPopUpSteps(popUp: PopUp, kit: CutKit): Generator<void, BuiltPopUp> {
  const layers: BuiltLayer[] = [];
  for (const layer of popUp.layers) layers.push(yield* buildLayerSteps(layer, kit));
  const stands: BuiltStand[] = [];
  for (const stand of popUp.stands) stands.push(yield* buildStandSteps(stand, kit));
  return { layers, stands };
}

export async function createWorld(
  canvas: HTMLCanvasElement,
  def: StageDef,
  binding: Binding,
  quiet: boolean,
  signal?: AbortSignal,
): Promise<World> {
  if (signal?.aborted) throw abortError();

  let disposed = false;
  const owned: { dispose(): void }[] = [];
  const running = new Map<string, { controls: AnimationPlaybackControls; done: () => void }>();
  const waiters: { pages: number[]; resolve: () => void }[] = [];
  let renderer: THREE.WebGLRenderer | null = null;
  let watch: ResizeObserver | null = null;
  let idleWait: WaitHandle | null = null;
  let request = 0;
  let listening = false;
  let visibilityBound = false;

  const lean = { x: 0, y: 0 };
  const point = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    lean.x = (e.clientX / innerWidth) * 2 - 1;
    lean.y = (e.clientY / innerHeight) * 2 - 1;
    wake();
  };
  const tilt = (e: DeviceOrientationEvent) => {
    if (e.gamma === null || e.beta === null) return;
    lean.x = Math.max(-1, Math.min(1, e.gamma / 24));
    lean.y = Math.max(-1, Math.min(1, (e.beta - 48) / 30));
    wake();
  };
  let wake = () => {};

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    signal?.removeEventListener("abort", cleanup);
    idleWait?.wake();
    idleWait = null;
    cancelAnimationFrame(request);
    running.forEach((r) => {
      r.controls.stop();
      r.done();
    });
    running.clear();
    watch?.disconnect();
    if (visibilityBound) document.removeEventListener("visibilitychange", wake);
    if (listening) {
      removeEventListener("pointermove", point);
      removeEventListener("deviceorientation", tilt);
    }
    owned.forEach((o) => o.dispose());
    owned.length = 0;
    renderer?.dispose();
    renderer = null;
    waiters.forEach((w) => w.resolve());
    waiters.length = 0;
  };
  signal?.addEventListener("abort", cleanup, { once: true });

  try {
    let sliceStart = performance.now();
    const checkSlice = async () => {
      if (disposed) throw abortError();
      if (performance.now() - sliceStart >= SLICE_MS) {
        await yieldTask();
        if (disposed) throw abortError();
        sliceStart = performance.now();
      }
    };
    const drain = async <T,>(gen: Generator<void, T>): Promise<T> => {
      let step = gen.next();
      while (!step.done) {
        await checkSlice();
        step = gen.next();
      }
      return step.value;
    };

    const mobile = window.matchMedia("(pointer: coarse)").matches || Math.min(innerWidth, innerHeight) < 600;
    const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: mobile ? "default" : "high-performance" });
    renderer = gl;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 20, 1600);
    const palette: Palette = readPalette();
    await checkSlice();

    const grain = paperGrain();
    owned.push(grain);
    await checkSlice();
    const spot = softSpot();
    const paper = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, map: grain, bumpMap: grain, bumpScale: 0.9 });
    const lit = new THREE.MeshBasicMaterial({ vertexColors: true });
    const haloMaterial = new THREE.SpriteMaterial({ map: spot, color: palette(["glow", "blush", 0.3]), transparent: true, opacity: 0.5, depthWrite: false });
    owned.push(spot, paper, lit, haloMaterial);
    const kit: CutKit = { palette, paper, lit, haloMaterial, owned };
    await checkSlice();

    const book = await drain(bindBookSteps(binding, palette, grain, owned));
    scene.add(book.object);
    await checkSlice();

    const table = new THREE.Mesh(new THREE.PlaneGeometry(1400, 900).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: palette(["l4", "l5", 0.3]), opacity: 0.3 }));
    table.position.y = -8.7;
    table.receiveShadow = true;
    scene.add(table);
    owned.push(table.geometry, table.material as THREE.Material);

    const fill = new THREE.HemisphereLight("#fff3e4", palette("blush"), 1.7);
    const key = new THREE.DirectionalLight("#fff4e6", 2.8);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -170, right: 170, top: 150, bottom: -120, near: 60, far: 620 });
    key.shadow.radius = 5;
    key.shadow.normalBias = 0.35;
    key.shadow.bias = -0.0006;
    // The one vermilion light. It goes to whoever is speaking.
    const glow = new THREE.PointLight(palette(["glow", "blush", 0.55]), 0, 150, 1.4);
    // In the evening the fire lights the page by itself, whoever is speaking.
    const fire = new THREE.PointLight(palette(["glow", "blush", 0.35]), 0, 170, 1.15);
    fire.position.set(0, 26, 48);
    scene.add(fill, key, key.target, glow, fire);

    const dustAt = Float32Array.from({ length: DUST * 3 }, (_, i) => (i % 3 === 0 ? (Math.random() - 0.5) * 230 : i % 3 === 1 ? Math.random() * 100 : (Math.random() - 0.3) * 110));
    const dustGeometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(dustAt, 3));
    const dustMaterial = new THREE.PointsMaterial({ map: spot, color: palette(["blush", "sheet", 0.35]), size: 2, transparent: true, opacity: 0, depthWrite: false });
    const dust = new THREE.Points(dustGeometry, dustMaterial);
    owned.push(dustGeometry, dustMaterial);
    scene.add(dust);
    await checkSlice();

    const attachPopUp = (built: BuiltPopUp) => {
      for (const layer of built.layers) scene.add(layer.left, layer.right);
      for (const stand of built.stands) scene.add(stand.object);
    };

    const popUps: (BuiltPopUp | null)[] = def.popUps.map(() => null);
    const jobs: (Generator<void, BuiltPopUp> | null)[] = def.popUps.map((p) => buildPopUpSteps(p, kit));
    const urgent: number[] = [];
    const compiled = new Set<string>();

    // Build only the first page before reporting ready; the rest build while the browser is idle.
    if (jobs[0]) {
      const first = await drain(jobs[0]);
      jobs[0] = null;
      attachPopUp(first);
      popUps[0] = first;
    }
    await checkSlice();

    let opened = 0;
    let turned = 0;
    let state: StageState = { page: 0, mood: "day", up: new Set() };
    let who: string | null = null;
    let loud = 0;
    let showToken = 0;

    /** Springs towards a value from wherever it is now, so a second press never makes it jump. */
    const go = (name: string, from: number, to: number, seconds: number, put: (v: number) => void): Promise<void> => {
      const before = running.get(name);
      before?.controls.stop();
      before?.done();
      running.delete(name);
      if (from === to) return Promise.resolve();
      if (quiet) {
        put(to);
        return Promise.resolve();
      }
      const controls = animate(from, to, { type: "spring", bounce: 0, visualDuration: seconds, restDelta: 0.0005, onUpdate: put });
      return new Promise((resolve) => {
        running.set(name, { controls, done: resolve });
        void controls.then(() => {
          if (running.get(name)?.controls === controls) running.delete(name);
          resolve();
        });
      });
    };

    const pagesOf = (i: number): Pages => {
      const part = (v: number) => Math.min(1, Math.max(0, v)) * Math.PI;
      return { left: Math.min(i === 0 ? Math.PI : part(turned - i + 1), opened * Math.PI), right: Math.min(part(turned - i), opened * Math.PI) };
    };

    let [wide, high] = [1, 1];
    let ratio = Math.min(devicePixelRatio, mobile ? 1.5 : 2);
    let dirty = true;
    let resting = false;
    const resize = () => {
      const box = canvas.getBoundingClientRect();
      if (box.width === 0) return;
      [wide, high] = [box.width, box.height];
      gl.setPixelRatio(ratio);
      gl.setSize(wide, high, false);
      camera.aspect = wide / high;
      dirty = true;
      wake();
    };
    watch = new ResizeObserver(resize);
    watch.observe(canvas);
    resize();

    const [yaw, pitch, pan, lampX, lampY, power] = [new Eased(0, 22), new Eased(0, 22), new Eased(0, 9), new Eased(-60, 14), new Eased(0, 10), new Eased(0, 26)];
    const [near, fireNow] = [new Eased(0, 3), new Eased(0, 6)];
    const [keyNow, fillNow, litNow, voice] = [new Eased(2.8, 8), new Eased(1.7, 8), new Eased(1, 8), new Eased(0, 260)];
    let last = 0;
    const eye = new THREE.Vector3();
    const look = new THREE.Vector3();
    const warm = new THREE.Color();
    const mix = THREE.MathUtils.lerp;

    const frameCamera = (dt: number, focus: number) => {
      const phone = wide < 760;
      const o = THREE.MathUtils.smoothstep(opened, 0, 1);
      const tall = 2 * Math.tan((FOV * Math.PI) / 360);
      const aspect = wide / high;
      const reach = (w: number, h: number, shareW: number, shareH: number) => Math.max(w / (shareW * aspect), h / shareH) / tall;
      const shut = phone ? reach(112, 104, 0.66, 0.34) : reach(112, 104, 0.5, 0.5);
      const stage = phone ? reach(150, 104, 1, 0.46) : reach(212, 120, 0.94, 0.63);
      // The camera is never quite still: a slow drift, and a slow step closer to whoever speaks.
      const distance = mix(shut, stage, o) * (1 - 0.03 * near.step(who === null ? 0 : 1, dt));
      pan.step(phone ? THREE.MathUtils.clamp(focus * 0.62, -40, 40) : focus * 0.07, dt);
      const still = quiet || (mobile && resting);
      const drift = still ? 0 : last / 1000;
      yaw.step(lean.x * 0.11 + Math.sin(drift * 0.17) * 0.035, dt);
      pitch.step(-lean.y * 0.045 + Math.sin(drift * 0.11) * 0.012, dt);
      const up = mix(0.98, 0.25, o) + pitch.value;
      look.set(mix(52, pan.value, o), mix(-2, 33, o), mix(0, 0, o));
      eye.set(Math.sin(yaw.value) * Math.cos(up), Math.sin(up), Math.cos(yaw.value) * Math.cos(up)).multiplyScalar(distance).add(look);
      camera.position.copy(eye);
      camera.lookAt(look);
      const [cx, cy] = [0.5, phone ? 0.3 : mix(0.36, 0.345, o)];
      camera.setViewOffset(wide, high, (0.5 - cx) * wide, (0.5 - cy) * high, wide, high);
    };

    const update = (dt: number, time: number): boolean => {
      const still = quiet || (mobile && resting);
      const mood = MOODS[state.mood];
      let moving = !still || running.size > 0;
      voice.step(loud, dt);
      if (voice.moving(loud)) moving = true;
      book.set(opened * Math.PI, turned % 1 !== 0 ? Math.min((turned % 1) * Math.PI, opened * Math.PI) : null);
      let focus = 0;
      let head = 40;
      popUps.forEach((popUp, i) => {
        if (!popUp) return;
        const pages = pagesOf(i);
        const seen = pages.left - pages.right > 0.03;
        for (const layer of popUp.layers) {
          layer.left.visible = layer.right.visible = seen;
          if (seen) foldLayer(layer.left, layer.right, layer.z, pages);
        }
        const rise = riseOf(pages);
        for (const stand of popUp.stands) {
          const { def: d } = stand;
          const speaking = d.role !== undefined && d.role === who && i === state.page;
          const upGoal = state.up.has(d.id) ? 1 : 0;
          const liftGoal = speaking ? 1 : 0;
          const up = quiet ? upGoal : stand.up.step(upGoal, dt);
          const lift = stand.lift.step(liftGoal, dt);
          if (stand.up.moving(upGoal) || stand.lift.moving(liftGoal)) moving = true;
          stand.object.visible = seen && up > 0.02;
          if (!stand.object.visible) continue;
          const scale = (d.scale ?? 1) * (1 + 0.035 * lift + (still ? 0 : 0.022 * lift * voice.value));
          const sway = still ? 0 : Math.sin(time * 1.1 + d.x) * 0.006 + (speaking ? voice.value * 0.018 : 0);
          foldStand(stand.object, { x: d.x, y: (d.y ?? 0) + lift * 1.6, z: d.z + lift * 2 }, pages, up * rise, sway, scale);
          if (d.flip) stand.object.matrix.multiply(FLIP);
          if (stand.arm && d.arm) {
            const swingGoal = speaking && !still ? 0.25 + voice.value : 0;
            stand.arm.rotation.z = ((stand.swing.step(swingGoal, dt) * d.arm.swing) * Math.PI) / 180;
            if (stand.swing.moving(swingGoal)) moving = true;
          }
          if (d.spin) {
            const angle = still ? 0 : (time * d.spin * Math.PI) / 180;
            stand.object.matrix.multiply(spinner.makeRotationZ(angle));
            // The seats hang straight down however far the wheel has gone.
            stand.seats.forEach((seat, seatIndex) => {
              const a = (seatIndex / stand.seats.length) * Math.PI * 2;
              seat.matrix.makeRotationZ(-angle).setPosition(Math.cos(a) * d.seats!.at, Math.sin(a) * d.seats!.at, 2.5);
            });
          }
          if (speaking) {
            focus = d.x;
            head = 78 * (d.scale ?? 1);
          }
        }
      });
      frameCamera(dt, focus);

      const spoken = who !== null && opened > 0.5;
      const lampXGoal = spoken ? focus * 1.25 - 26 : -64;
      const powerGoal = spoken ? 1 : 0;
      lampX.step(lampXGoal, dt);
      lampY.step(mood.low, dt);
      key.position.set(lampX.value, 205 - lampY.value * 95, 235);
      key.target.position.set(focus * 0.4, 20, 0);
      key.color.lerp(warm.set(mood.tint), Math.min(1, dt * 1.6));
      if (Math.abs(key.color.r - warm.r) + Math.abs(key.color.g - warm.g) + Math.abs(key.color.b - warm.b) > 0.005) moving = true;
      key.intensity = keyNow.step(mood.key, dt);
      fill.intensity = fillNow.step(mood.fill, dt);
      lit.color.setScalar(litNow.step(mood.lit, dt) * (still ? 1 : 1 + Math.sin(time * 9) * 0.008 + Math.sin(time * 5.3) * 0.012));
      glow.position.set(focus * 0.92, head + 6, 46);
      glow.intensity = power.step(powerGoal, dt) * 270 * (1 + voice.value * 0.5);
      fire.intensity = fireNow.step(mood.fire, dt) * 400 * (still ? 1 : 1 + Math.sin(time * 7.7) * 0.03 + Math.sin(time * 4.1) * 0.04);
      fill.color.lerp(warm.set(mood.tint), Math.min(1, dt * 1.6));
      if (
        lampX.moving(lampXGoal) ||
        lampY.moving(mood.low) ||
        keyNow.moving(mood.key) ||
        fillNow.moving(mood.fill) ||
        litNow.moving(mood.lit) ||
        power.moving(powerGoal) ||
        fireNow.moving(mood.fire) ||
        near.moving(who === null ? 0 : 1) ||
        pan.moving(wide < 760 ? THREE.MathUtils.clamp(focus * 0.62, -40, 40) : focus * 0.07) ||
        yaw.moving(lean.x * 0.11 + Math.sin((still ? 0 : last / 1000) * 0.17) * 0.035) ||
        pitch.moving(-lean.y * 0.045 + Math.sin((still ? 0 : last / 1000) * 0.11) * 0.012)
      ) moving = true;

      dustMaterial.opacity = opened * 0.75;
      if (!still) {
        for (let i = 0; i < DUST; i++) {
          dustAt[i * 3] += Math.sin(time * 0.3 + i) * dt * 1.5;
          dustAt[i * 3 + 1] += dt * (0.7 + (i % 5) * 0.32);
          if (dustAt[i * 3 + 1] > 104) dustAt[i * 3 + 1] = 0;
        }
        dustGeometry.attributes.position.needsUpdate = true;
      }
      return moving;
    };

    const compileObjects = async (targets: THREE.Object3D[], start = performance.now()) => {
      if (targets.length === 0) return;
      const pending: Promise<THREE.Object3D>[] = [];
      let clock = start;
      for (const target of targets) {
        if (disposed) return;
        pending.push(gl.compileAsync(target, camera, scene));
        if (performance.now() - clock >= SLICE_MS) {
          await yieldTask();
          if (disposed) return;
          clock = performance.now();
        }
      }
      await Promise.all(pending);
    };

    // Position the camera and lights, pre-upload textures in slices, and compile shaders off-thread.
    update(0, 0);
    await checkSlice();
    for (const texture of [grain, spot, ...book.textures]) {
      gl.initTexture(texture);
      await checkSlice();
    }
    await compileObjects(collectTargets(scene, compiled), sliceStart);
    if (disposed) throw abortError();
    // Start rendering in a fresh task so shader compilation and the first draw never share one.
    await yieldTask();
    if (disposed) throw abortError();

    const isReady = (page: number) => page < 0 || page >= popUps.length || popUps[page] !== null;

    const notifyWaiters = () => {
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].pages.every(isReady)) {
          const resolve = waiters[i].resolve;
          waiters.splice(i, 1);
          resolve();
        }
      }
    };

    const finishPopUp = async (index: number, built: BuiltPopUp) => {
      if (disposed) return;
      // Match the settled state of stands built up front so newly built pages rise on time.
      for (const stand of built.stands) stand.up.value = state.up.has(stand.def.id) ? 1 : 0;
      attachPopUp(built);
      const targets: THREE.Object3D[] = [];
      for (const layer of built.layers) targets.push(...collectTargets(layer.left, compiled), ...collectTargets(layer.right, compiled));
      for (const stand of built.stands) targets.push(...collectTargets(stand.object, compiled));
      if (targets.length > 0) await compileObjects(targets);
      if (disposed) return;
      popUps[index] = built;
      dirty = true;
      wake();
      notifyWaiters();
    };

    const nextJob = (): { index: number; isUrgent: boolean } | null => {
      while (urgent.length > 0) {
        const index = urgent[0];
        if (jobs[index]) return { index, isUrgent: true };
        urgent.shift();
      }
      for (let i = 0; i < jobs.length; i++) if (jobs[i]) return { index: i, isUrgent: false };
      return null;
    };

    let pumping = false;
    const pump = async () => {
      if (pumping) return;
      pumping = true;
      let start = performance.now();
      try {
        while (!disposed) {
          let next = nextJob();
          if (!next) return;
          let budget = SLICE_MS;
          if (!next.isUrgent) {
            idleWait = waitIdle();
            budget = await idleWait.promise;
            idleWait = null;
            if (disposed) return;
            next = nextJob();
            if (!next) return;
            if (next.isUrgent) budget = SLICE_MS;
            else if (budget <= 0) continue;
            start = performance.now();
          } else if (performance.now() - start >= SLICE_MS) {
            await yieldTask();
            if (disposed) return;
            start = performance.now();
            next = nextJob();
            if (!next) return;
          }
          const job = jobs[next.index];
          if (!job) continue;
          let step = job.next();
          while (!step.done && performance.now() - start < budget) step = job.next();
          if (step.done) {
            jobs[next.index] = null;
            await finishPopUp(next.index, step.value);
            if (performance.now() - start >= SLICE_MS) {
              await yieldTask();
              if (disposed) return;
              start = performance.now();
            }
          } else if (next.isUrgent) {
            await yieldTask();
            if (disposed) return;
            start = performance.now();
          }
        }
      } finally {
        pumping = false;
      }
    };

    const ensurePages = (pages: number[]): Promise<void> => {
      const missing = pages.filter((p) => !isReady(p));
      if (missing.length === 0) return Promise.resolve();
      // Promote requested pages ahead of idle work and wake the idle timer immediately.
      for (let i = missing.length - 1; i >= 0; i--) {
        const at = urgent.indexOf(missing[i]);
        if (at !== -1) urgent.splice(at, 1);
        urgent.unshift(missing[i]);
      }
      idleWait?.wake();
      void pump();
      return new Promise((resolve) => {
        waiters.push({ pages: missing, resolve });
      });
    };

    const pagesNeeded = (from: number, to: number): number[] => {
      if (opened < 0.01) return [to];
      const [lo, hi] = from <= to ? [Math.floor(from), Math.ceil(to)] : [Math.floor(to), Math.ceil(from)];
      const pages: number[] = [];
      if (from <= to) {
        for (let i = lo; i <= hi; i++) if (i >= 0 && i < popUps.length) pages.push(i);
      } else {
        for (let i = hi; i >= lo; i--) if (i >= 0 && i < popUps.length) pages.push(i);
      }
      return pages;
    };

    if (!quiet) {
      addEventListener("pointermove", point, { passive: true });
      addEventListener("deviceorientation", tilt);
      listening = true;
    }

    let slow = 0;
    const frame = (now: number) => {
      request = 0;
      const gap = (now - last) / 1000;
      last = now;
      if (gap > 0.5 && !dirty) {
        if (!disposed && !document.hidden) request = requestAnimationFrame(frame);
        return;
      }
      // A machine that cannot keep up gets fewer pixels, never fewer frames.
      if (gap <= 0.5) {
        slow = gap > 0.024 ? slow + 1 : Math.max(0, slow - 0.5);
        if (slow > 40 && ratio > 1) {
          ratio = Math.max(1, ratio - 0.35);
          slow = 0;
          resize();
        }
      }
      const moving = update(Math.min(Math.max(gap, 0), 0.034), now / 1000);
      gl.render(scene, camera);
      dirty = false;
      if (!disposed && !document.hidden && (!mobile || moving)) request = requestAnimationFrame(frame);
    };
    wake = () => {
      if (!request && !disposed && !document.hidden) {
        last = performance.now();
        request = requestAnimationFrame(frame);
      }
    };
    document.addEventListener("visibilitychange", wake);
    visibilityBound = true;
    wake();
    void pump();

    return {
      open: () => {
        if (disposed) return Promise.resolve();
        dirty = true;
        const done = go("open", opened, 1, 1.5, (v) => (opened = v));
        wake();
        return done;
      },
      shut: () => {
        if (disposed) return Promise.resolve();
        dirty = true;
        const done = go("open", opened, 0, 1.5, (v) => (opened = v));
        wake();
        return done;
      },
      async show(next) {
        if (disposed) return;
        const token = ++showToken;
        if (!pagesNeeded(turned, next.page).every(isReady)) {
          // Hold the current turn still until every page along the turn is built, so there is never a hole.
          const before = running.get("turn");
          if (before) {
            before.controls.stop();
            before.done();
            running.delete("turn");
          }
          while (!disposed && token === showToken) {
            const missing = pagesNeeded(turned, next.page).filter((p) => !isReady(p));
            if (missing.length === 0) break;
            await ensurePages(missing);
          }
          if (disposed || token !== showToken) return;
        }
        state = next;
        if (opened < 0.01) turned = next.page;
        dirty = true;
        const done = go("turn", turned, next.page, 1.25, (v) => (turned = v));
        wake();
        return done;
      },
      speaker: (role) => {
        who = role;
        dirty = true;
        wake();
      },
      level: (value) => {
        loud = value;
        dirty = true;
        wake();
      },
      idle: (on) => {
        resting = on;
        dirty = true;
        wake();
      },
      dispose: cleanup,
    };
  } catch (err) {
    cleanup();
    throw err;
  }
}

const FLIP = new THREE.Matrix4().makeScale(-1, 1, 1);
const spinner = new THREE.Matrix4();
