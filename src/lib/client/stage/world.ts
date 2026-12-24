import { animate, type AnimationPlaybackControls } from "motion";
import * as THREE from "three";
import { times, type Piece } from "./cut";
import { bindBook, type Binding } from "./book";
import { foldLayer, foldStand, riseOf, type Pages } from "./fold";
import { cutAll, paperGrain, readPalette, softSpot, trim, type Palette } from "./paper";
import type { Layer, Mood, StageDef, StageState, Stand } from "./stageTypes";

export interface World {
  open(): Promise<void>;
  shut(): Promise<void>;
  show(state: StageState): Promise<void>;
  /** Who has the light. Null is the narrator, and the light opens out. */
  speaker(role: string | null): void;
  /** How loud the voice is now, 0 to 1. */
  level(value: number): void;
  dispose(): void;
}

const FOV = 26;
const DUST = 70;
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
}

interface BuiltLayer { left: THREE.Object3D; right: THREE.Object3D; z: number }
interface BuiltStand { def: Stand; object: THREE.Object3D; arm: THREE.Object3D | null; seats: THREE.Object3D[]; up: Eased; lift: Eased; swing: Eased }

export function createWorld(canvas: HTMLCanvasElement, def: StageDef, binding: Binding, quiet: boolean): World {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 20, 1600);
  const palette: Palette = readPalette();
  const grain = paperGrain();
  const spot = softSpot();
  const paper = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, map: grain, bumpMap: grain, bumpScale: 0.9 });
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true });
  const owned: { dispose(): void }[] = [grain, spot, paper, lit];

  const book = bindBook(binding, palette, grain);
  scene.add(book.object);

  const table = new THREE.Mesh(new THREE.PlaneGeometry(1400, 900).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: palette(["l4", "l5", 0.3]), opacity: 0.3 }));
  table.position.y = -8.7;
  table.receiveShadow = true;
  scene.add(table);
  owned.push(table.geometry, table.material as THREE.Material);

  const fill = new THREE.HemisphereLight("#fff3e4", palette("blush"), 1.7);
  const key = new THREE.DirectionalLight("#fff4e6", 2.8);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(2048);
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

  const halo = (piece: Piece): THREE.Sprite => {
    const box = new THREE.Box2().setFromPoints(piece.cut.flat().map(([x, y]) => new THREE.Vector2(x, y)));
    const material = new THREE.SpriteMaterial({ map: spot, color: palette(["glow", "blush", 0.3]), transparent: true, opacity: 0.5, depthWrite: false });
    owned.push(material);
    const sprite = new THREE.Sprite(material);
    const [centre, span] = [box.getCenter(new THREE.Vector2()), box.getSize(new THREE.Vector2())];
    sprite.position.set(centre.x, centre.y, 9);
    sprite.scale.set(span.x * 2.5, span.y * 2.3, 1);
    return sprite;
  };

  /** Card and lit paper as two meshes. The half of a wide sheet is cut at the fold and at the ground. */
  const build = (pieces: Piece[], half?: 1 | -1): THREE.Group => {
    const group = new THREE.Group();
    for (const glowing of [false, true]) {
      let geometry = cutAll(pieces.filter((p) => Boolean(p.lit) === glowing), palette);
      if (!geometry) continue;
      if (half) {
        const above = trim(geometry, 1, 1);
        geometry.dispose();
        geometry = trim(above, 0, half);
        above.dispose();
        if (geometry.attributes.position.count === 0) continue;
      }
      owned.push(geometry);
      const mesh = new THREE.Mesh(geometry, glowing ? lit : paper);
      mesh.castShadow = !glowing;
      mesh.receiveShadow = !glowing;
      group.add(mesh);
    }
    group.matrixAutoUpdate = false;
    scene.add(group);
    return group;
  };
  const buildLayer = (layer: Layer): BuiltLayer => ({ left: build(layer.pieces, -1), right: build(layer.pieces, 1), z: layer.z });
  const buildStand = (stand: Stand): BuiltStand => {
    const moving = stand.pieces.filter((p) => p.joint);
    const object = build(stand.pieces.filter((p) => !p.joint));
    for (const p of stand.pieces) if (p.lit) object.add(halo(p));
    let arm: THREE.Object3D | null = null;
    if (stand.arm && moving.length > 0) {
      const [ax, ay] = stand.arm.at;
      const inner = build(moving);
      inner.matrixAutoUpdate = true;
      inner.position.set(-ax, -ay, 0);
      arm = new THREE.Group();
      arm.position.set(ax, ay, 0);
      arm.add(inner);
      object.add(arm);
    }
    const seats = times(stand.seats?.count ?? 0, () => {
      const seat = build(stand.seats!.pieces);
      object.add(seat);
      return seat;
    });
    return { def: stand, object, arm, seats, up: new Eased(0, 70), lift: new Eased(0, 50), swing: new Eased(0, 90) };
  };
  const popUps = def.popUps.map((p) => ({ layers: p.layers.map(buildLayer), stands: p.stands.map(buildStand) }));

  const dustAt = Float32Array.from({ length: DUST * 3 }, (_, i) => (i % 3 === 0 ? (Math.random() - 0.5) * 230 : i % 3 === 1 ? Math.random() * 100 : (Math.random() - 0.3) * 110));
  const dustGeometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(dustAt, 3));
  const dustMaterial = new THREE.PointsMaterial({ map: spot, color: palette(["blush", "sheet", 0.35]), size: 2, transparent: true, opacity: 0, depthWrite: false });
  const dust = new THREE.Points(dustGeometry, dustMaterial);
  owned.push(dustGeometry, dustMaterial);
  scene.add(dust);

  let opened = 0;
  let turned = 0;
  let state: StageState = { page: 0, mood: "day", up: new Set() };
  let who: string | null = null;
  let loud = 0;
  const running = new Map<string, { controls: AnimationPlaybackControls; done: () => void }>();
  /** Springs towards a value from wherever it is now, so a second press never makes it jump. */
  const go = (name: string, from: number, to: number, seconds: number, put: (v: number) => void): Promise<void> => {
    const before = running.get(name);
    before?.controls.stop();
    before?.done();
    if (from === to) return Promise.resolve();
    if (quiet) {
      put(to);
      return Promise.resolve();
    }
    const controls = animate(from, to, { type: "spring", bounce: 0, visualDuration: seconds, restDelta: 0.0005, onUpdate: put });
    return new Promise((resolve) => {
      running.set(name, { controls, done: resolve });
      void controls.then(() => resolve());
    });
  };

  const pagesOf = (i: number): Pages => {
    const part = (v: number) => Math.min(1, Math.max(0, v)) * Math.PI;
    return { left: Math.min(i === 0 ? Math.PI : part(turned - i + 1), opened * Math.PI), right: Math.min(part(turned - i), opened * Math.PI) };
  };

  let [wide, high] = [1, 1];
  let ratio = Math.min(devicePixelRatio, 2);
  const resize = () => {
    const box = canvas.getBoundingClientRect();
    if (box.width === 0) return;
    [wide, high] = [box.width, box.height];
    renderer.setPixelRatio(ratio);
    renderer.setSize(wide, high, false);
    camera.aspect = wide / high;
  };
  const watch = new ResizeObserver(resize);
  watch.observe(canvas);
  resize();

  const lean = { x: 0, y: 0 };
  const point = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    lean.x = (e.clientX / innerWidth) * 2 - 1;
    lean.y = (e.clientY / innerHeight) * 2 - 1;
  };
  const tilt = (e: DeviceOrientationEvent) => {
    if (e.gamma === null || e.beta === null) return;
    lean.x = Math.max(-1, Math.min(1, e.gamma / 24));
    lean.y = Math.max(-1, Math.min(1, (e.beta - 48) / 30));
  };
  if (!quiet) {
    addEventListener("pointermove", point, { passive: true });
    addEventListener("deviceorientation", tilt);
  }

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
    const drift = quiet ? 0 : last / 1000;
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

  const update = (dt: number, time: number) => {
    const mood = MOODS[state.mood];
    voice.step(loud, dt);
    book.set(opened * Math.PI, turned % 1 !== 0 ? Math.min((turned % 1) * Math.PI, opened * Math.PI) : null);
    let focus = 0;
    let head = 40;
    popUps.forEach((popUp, i) => {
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
        const up = quiet ? Number(state.up.has(d.id)) : stand.up.step(state.up.has(d.id) ? 1 : 0, dt);
        const lift = stand.lift.step(speaking ? 1 : 0, dt);
        stand.object.visible = seen && up > 0.02;
        if (!stand.object.visible) continue;
        const scale = (d.scale ?? 1) * (1 + 0.035 * lift + (quiet ? 0 : 0.022 * lift * voice.value));
        const sway = quiet ? 0 : Math.sin(time * 1.1 + d.x) * 0.006 + (speaking ? voice.value * 0.018 : 0);
        foldStand(stand.object, { x: d.x, y: (d.y ?? 0) + lift * 1.6, z: d.z + lift * 2 }, pages, up * rise, sway, scale);
        if (d.flip) stand.object.matrix.multiply(FLIP);
        if (stand.arm && d.arm) stand.arm.rotation.z = ((stand.swing.step(speaking && !quiet ? 0.25 + voice.value : 0, dt) * d.arm.swing) * Math.PI) / 180;
        if (d.spin) {
          const angle = quiet ? 0 : (time * d.spin * Math.PI) / 180;
          stand.object.matrix.multiply(spinner.makeRotationZ(angle));
          // The seats hang straight down however far the wheel has gone.
          stand.seats.forEach((seat, i) => {
            const a = (i / stand.seats.length) * Math.PI * 2;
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
    lampX.step(spoken ? focus * 1.25 - 26 : -64, dt);
    lampY.step(mood.low, dt);
    key.position.set(lampX.value, 205 - lampY.value * 95, 235);
    key.target.position.set(focus * 0.4, 20, 0);
    key.color.lerp(warm.set(mood.tint), Math.min(1, dt * 1.6));
    key.intensity = keyNow.step(mood.key, dt);
    fill.intensity = fillNow.step(mood.fill, dt);
    lit.color.setScalar(litNow.step(mood.lit, dt) * (quiet ? 1 : 1 + Math.sin(time * 9) * 0.008 + Math.sin(time * 5.3) * 0.012));
    glow.position.set(focus * 0.92, head + 6, 46);
    glow.intensity = power.step(spoken ? 1 : 0, dt) * 270 * (1 + voice.value * 0.5);
    fire.intensity = fireNow.step(mood.fire, dt) * 400 * (quiet ? 1 : 1 + Math.sin(time * 7.7) * 0.03 + Math.sin(time * 4.1) * 0.04);
    fill.color.lerp(warm.set(mood.tint), Math.min(1, dt * 1.6));

    dustMaterial.opacity = opened * 0.75;
    if (!quiet) {
      for (let i = 0; i < DUST; i++) {
        dustAt[i * 3] += Math.sin(time * 0.3 + i) * dt * 1.5;
        dustAt[i * 3 + 1] += dt * (0.7 + (i % 5) * 0.32);
        if (dustAt[i * 3 + 1] > 104) dustAt[i * 3 + 1] = 0;
      }
      dustGeometry.attributes.position.needsUpdate = true;
    }
  };

  let [slow, request] = [0, 0];
  const frame = (now: number) => {
    request = requestAnimationFrame(frame);
    const gap = (now - last) / 1000;
    last = now;
    if (gap > 0.5) return;
    // A machine that cannot keep up gets fewer pixels, never fewer frames.
    slow = gap > 0.024 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 40 && ratio > 1) {
      ratio = Math.max(1, ratio - 0.35);
      slow = 0;
      resize();
    }
    update(Math.min(gap, 0.034), now / 1000);
    renderer.render(scene, camera);
  };
  const wake = () => {
    cancelAnimationFrame(request);
    if (!document.hidden) request = requestAnimationFrame(frame);
  };
  document.addEventListener("visibilitychange", wake);
  wake();

  return {
    open: () => go("open", opened, 1, 1.5, (v) => (opened = v)),
    shut: () => go("open", opened, 0, 1.5, (v) => (opened = v)),
    show(next) {
      state = next;
      if (opened < 0.01) turned = next.page;
      return go("turn", turned, next.page, 1.25, (v) => (turned = v));
    },
    speaker: (role) => void (who = role),
    level: (value) => void (loud = value),
    dispose() {
      cancelAnimationFrame(request);
      running.forEach((r) => r.controls.stop());
      watch.disconnect();
      document.removeEventListener("visibilitychange", wake);
      removeEventListener("pointermove", point);
      removeEventListener("deviceorientation", tilt);
      book.dispose();
      owned.forEach((o) => o.dispose());
      renderer.dispose();
    },
  };
}

const FLIP = new THREE.Matrix4().makeScale(-1, 1, 1);
const spinner = new THREE.Matrix4();
