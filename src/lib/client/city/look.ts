import * as THREE from "three";
import type { Loop } from "../stage/cut";
import { disc } from "./kit";
import { Model, type Pane } from "./solids";

/** The paper, the light in the windows and the light of the sky. The whole city and one book seen from close by share all of it, so they are one place. */

/** The longest any one piece of work may hold the page, in milliseconds. */
export const SLICE = 7;
export const wait = () => new Promise<void>((done) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); done(); }; c.port2.postMessage(0); });
export const clamp = THREE.MathUtils.clamp;
export const mix = THREE.MathUtils.lerp;
export const smooth = (t: number) => { const v = clamp(t, 0, 1); return v * v * (3 - 2 * v); };
export const glide = (t: number) => { const v = clamp(t, 0, 1); return v < 0.5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2; };
/** Card that stands up goes a little too far, and comes back. */
export const stand = (t: number) => { const v = clamp(t, 0, 1) - 1; return 1 + 2.1 * v ** 3 + 1.1 * v ** 2; };

/** Work done in slices. The function it gives back waits whenever the page needs a turn, and ends everything once nobody wants the result. */
export function slices(signal: AbortSignal, gone: () => boolean) {
  let start = performance.now();
  return async (always = false) => {
    if (always || performance.now() - start >= SLICE) { await wait(); start = performance.now(); }
    if (gone() || signal.aborted) throw new DOMException("Gone", "AbortError");
  };
}
export type Keep = <T extends { dispose(): void }>(thing: T) => T;

/** How long one window takes to light, in seconds. */
export const KINDLE = 0.16;
const VERTEX = /* glsl */ `
attribute float aLit; attribute float aAt; attribute float aBook; attribute float aId;
uniform float uClock; uniform float uTouch; uniform float uAir; uniform float uMeant; uniform vec4 uWave; uniform float uWaveUp; uniform float uRun; uniform float uRunUp; uniform float uFlareId; uniform float uFlare;
varying vec2 vUv; varying float vLit; varying float vOn; varying float vMeant; varying float vWave; varying float vFlare;
void main() {
  vUv = uv; float up = smoothstep(aAt, aAt + ${KINDLE.toFixed(2)}, uClock); vLit = aLit * up; vOn = abs(aBook - uTouch) < 0.5 ? 1.0 : 0.0;
  vMeant = abs(aId - uMeant) < 0.5 ? up * (0.8 + 0.2 * sin(uAir * 2.1)) : 0.0;
  vFlare = abs(aId - uFlareId) < 0.5 ? uFlare : 0.0;
  vec4 at = modelMatrix * vec4(position, 1.0);
  float off = (distance(at.xyz, uWave.xyz) - uWave.w) / 26.0;
  vWave = uWaveUp * exp(-off * off);
  // The lights beside the road are numbered from the edge of the page upwards.
  if (aId < -50.0) { float k = (-100.0 - aId - uRun) * 0.55; vWave += uRunUp * exp(-k * k) * 2.2; }
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
const PANE = /* glsl */ `
uniform float uNight; uniform vec3 uDark; uniform vec3 uDay; uniform vec3 uDayRim; uniform vec3 uCore; uniform vec3 uWarm; uniform vec3 uRim; varying vec2 vUv; varying float vLit; varying float vOn; varying float vMeant; varying float vWave; varying float vFlare;
void main() {
  vec2 p = (vUv - vec2(0.5, 0.36)) * vec2(1.5, 1.05);
  float d = length(p);
  vec3 fire = mix(mix(uCore, uWarm, smoothstep(0.05, 0.42, d)), uRim, smoothstep(0.36, 0.95, d));
  // A low light is an ember, not a pale one. White that is only half there looks grey.
  fire = mix(uRim * (1.0 - 0.35 * d), fire, smoothstep(0.08, 0.75, vLit));
  vec3 lit = mix(mix(uDay, uDayRim, smoothstep(0.1, 0.8, d)), fire, uNight);
  // A dark window has a faint warm edge: the room is there, and waits.
  vec2 q = abs(vUv - 0.5) * 2.0;
  vec3 waits = uDark * (0.75 + 1.9 * pow(max(q.x, q.y), 3.0) + 0.5 * vUv.y);
  // The window that is meant next holds an ember, and every pane catches the light that goes by.
  waits += uRim * vMeant * (0.62 - 0.34 * d) + uRim * vWave * 0.42;
  vec3 seen = mix(waits, lit * (1.0 + 0.25 * vOn + 0.22 * vWave), vLit);
  gl_FragColor = vec4(mix(seen, uCore * 1.12, vFlare * (1.0 - 0.45 * d)), 1.0);
  #include <colorspace_fragment>
}`;
const HALO = /* glsl */ `
uniform float uNight; uniform vec3 uGlow; varying vec2 vUv; varying float vLit; varying float vOn; varying float vMeant; varying float vWave; varying float vFlare;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = pow(max(0.0, 1.0 - d), 2.1) * uNight * (vLit * (1.0 + 0.5 * vOn + 0.6 * vWave) + vMeant * 0.5 + vWave * 0.12 + vFlare * 0.55);
  // The brightest light is redder at its edge, or pale paper would turn yellow under it.
  gl_FragColor = vec4(uGlow * mix(vec3(1.0, 0.84, 0.78), vec3(1.0, 0.36, 0.32), min(1.0, vFlare + vWave)) * a, a);
}`;

export interface Lit { geometry: THREE.BufferGeometry; relight(light: number[]): void }
/** One pane or one patch of light: four corners against the clock, the room it belongs to, and how much of its light it shows. also: a second room that must be lit as well. uv: its corners in the picture of the light, when they are not the usual ones. */
export interface Patch { p: number[]; room: number; share: number; also?: number; uv?: number[][] }
const SQUARE = [[0, 0], [1, 0], [1, 1], [0, 1]];
/** book: the number that is told apart when one is touched. Left out, each room is its own. id: the number of one window in the whole picture, by which it can be meant or lit alone. */
export function patches(quads: Patch[], light: number[], when: (room: number) => number, book?: number, id: (room: number) => number = (room) => room): Lit {
  const given = (now: number[], { room, share, also }: Patch) => Math.min(now[room] ?? 0, also === undefined ? 1 : (now[also] ?? 0)) * share;

  const made = new THREE.BufferGeometry();
  const n = quads.length;
  const [pos, uv] = [new Float32Array(n * 18), new Float32Array(n * 12)];
  const [lit, at, own, one] = [0, 1, 2, 3].map(() => new Float32Array(n * 6));
  const corner = [0, 1, 2, 0, 2, 3];
  quads.forEach((quad, q) => corner.forEach((c, i) => {
    pos.set(quad.p.slice(c * 3, c * 3 + 3), (q * 6 + i) * 3);
    uv.set((quad.uv ?? SQUARE)[c], (q * 6 + i) * 2);
    lit[q * 6 + i] = given(light, quad);
    at[q * 6 + i] = when(quad.room);
    own[q * 6 + i] = book ?? quad.room;
    one[q * 6 + i] = id(quad.room);
  }));
  for (const [name, data, size] of [["position", pos, 3], ["uv", uv, 2], ["aLit", lit, 1], ["aAt", at, 1], ["aBook", own, 1], ["aId", one, 1]] as const) made.setAttribute(name, new THREE.BufferAttribute(data, size));
  return { geometry: made, relight(now) { quads.forEach((quad, q) => lit.fill(given(now, quad), q * 6, q * 6 + 6)); made.getAttribute("aLit").needsUpdate = true; } };
}
export const upright = (x: number, y: number, z: number, w: number, h: number) => [x - w, y - h, z, x + w, y - h, z, x + w, y + h, z, x - w, y + h, z];
export const flat = (x: number, y: number, z: number, w: number, d: number) => [x - w, y, z + d, x + w, y, z + d, x + w, y, z - d, x - w, y, z - d];

/** The windows of one book: what is seen in the holes, and the light they throw on the paper round them. */
export function windows(panes: (Pane & { spill?: number })[], light: number[], book: number, when: (room: number) => number, id?: (room: number) => number) {
  return {
    pane: patches(panes.map((p) => ({ p: upright(p.x, p.y, p.z, p.w / 2, p.h / 2), room: p.room, share: 1 })), light, when, book, id),
    halo: patches(panes.flatMap((p) => [
      { p: upright(p.x, p.y - 0.3, p.z + 1.35, p.w * 2.1, p.h * 1.75), room: p.room, share: 0.62 },
      { p: upright(p.x, p.y - 0.8, p.z + 1.6, p.w * 5.4, p.h * 4), room: p.room, share: 0.15 },
      ...(p.y < 6 ? [{ p: p.spill === undefined ? flat(p.x, 0.3, p.z + 4.4, p.w * 2.5, 6.6) : flat(p.x, 0.12, p.z + p.spill, p.w * 3.4, p.h * 2.2), room: p.room, share: 0.74 }] : []),
    ]), light, when, book, id),
  };
}

/** The inks everything is made with. */
export function inks(keep: Keep, grain: THREE.Texture, lamp: boolean) {
  const paper = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, map: grain, bumpMap: grain, bumpScale: 0.7 }));
  const uniforms = {
    uClock: { value: 0 }, uNight: { value: lamp ? 1 : 0 }, uTouch: { value: -1 }, uAir: { value: 0 }, uMeant: { value: -1 }, uWave: { value: new THREE.Vector4() }, uWaveUp: { value: 0 }, uRun: { value: 0 }, uRunUp: { value: 0 }, uFlareId: { value: -1 }, uFlare: { value: 0 }, uDark: { value: new THREE.Color() }, uDay: { value: new THREE.Color("#ffd9a3") }, uDayRim: { value: new THREE.Color("#ef9450") },
    uCore: { value: new THREE.Color("#fff4dc") }, uWarm: { value: new THREE.Color("#ffc883") }, uRim: { value: new THREE.Color("#f07f35") }, uGlow: { value: new THREE.Color("#ffac74") },
  };
  const paneInk = keep(new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: PANE }));
  const haloInk = keep(new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: HALO, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  return { paper, uniforms, paneInk, haloInk };
}

/** The moon, or the sun: rings of paper, one before the other. */
export function moon(keep: Keep, grain: THREE.Texture, wide: number) {
  const sky = new THREE.Group();
  const RINGS = [["#ffe4c0", "#3b2015"], ["#fcd3a6", "#55301e"], ["#f8bf8a", "#81492c"], ["#f0a76b", "#e3b083"]] as const;
  const rings = RINGS.map(([day, night], i) => {
    const m = new Model();
    m.card([disc(0, 0, wide * [1, 0.85, 0.7, 0.55][i]).map(([a, b]) => [a, b] as Loop[number])], 0, "cream");
    const ink = keep(new THREE.MeshBasicMaterial({ map: grain, fog: false }));
    const mesh = new THREE.Mesh(keep(m.geometry(-1e4)), ink);
    mesh.position.z = i * 1.6;
    sky.add(mesh);
    return { ink, day: new THREE.Color(day), night: new THREE.Color(night) };
  });
  return { sky, light(night: number) { for (const ring of rings) ring.ink.color.lerpColors(ring.day, ring.night, night); } };
}

/** The stars cut from paper: across, up, and size. */
export const STARS = [[-1.62, 0.93, 2.3], [-1.28, 0.7, 1.2], [-1.02, 1.02, 1.5], [-0.82, 0.83, 0.9], [-1.9, 0.6, 1.4], [1.7, 0.98, 1.5], [1.36, 0.84, 2.5], [1.02, 1.03, 1], [0.86, 0.9, 1.6], [1.92, 0.7, 1.1], [-0.72, 1.06, 1], [2.1, 0.88, 0.9]] as const;

export const MOOD = {
  // By night the moon is a pale light from high on one side, and the shade is warm. So every fold of an unlit house can be read.
  fill: [new THREE.Color("#fff6ea"), new THREE.Color("#7d5a4a"), 1.75, 0.72], under: [new THREE.Color("#dba47c"), new THREE.Color("#2e150c")],
  key: [new THREE.Color("#fff0da"), new THREE.Color("#ffe8d2"), 2.7, 1.45], rim: [new THREE.Color("#ffe2bf"), new THREE.Color("#ffa266"), 0.5, 2.3],
  far: [new THREE.Color("#efcda6"), new THREE.Color("#5b3220")], mid: [new THREE.Color("#e3b88a"), new THREE.Color("#371b10")],
  fog: [new THREE.Color("#f8e4c9"), new THREE.Color("#3a1d11")], dark: [new THREE.Color("#7d472e"), new THREE.Color("#3a1b10")],
} as const;

/** One soft key light, the light of the sky, and a rim from behind. */
export function daylight(scene: THREE.Scene) {
  const fill = new THREE.HemisphereLight();
  const key = new THREE.DirectionalLight();
  const rim = new THREE.DirectionalLight();
  key.castShadow = true;
  key.shadow.radius = 4;
  key.shadow.normalBias = 0.25;
  key.shadow.bias = -0.0005;
  const fog = (scene.fog = new THREE.Fog("#000", 1, 2));
  scene.add(fill, key, key.target, rim);
  return {
    key, rim, fog,
    set(night: number, uniforms: ReturnType<typeof inks>["uniforms"]) {
      for (const [light, tone] of [[fill, MOOD.fill], [key, MOOD.key], [rim, MOOD.rim]] as const) { light.color.lerpColors(tone[0], tone[1], night); light.intensity = mix(tone[2], tone[3], night); }
      fill.groundColor.lerpColors(MOOD.under[0], MOOD.under[1], night);
      fog.color.lerpColors(MOOD.fog[0], MOOD.fog[1], night);
      uniforms.uDark.value.lerpColors(MOOD.dark[0], MOOD.dark[1], night);
      uniforms.uNight.value = night;
    },
  };
}
