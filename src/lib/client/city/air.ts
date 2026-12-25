import * as THREE from "three";
import { clamp, mix, smooth, type inks, type Keep } from "./look";

/** What moves in the air over the city: folded birds, the smoke of the houses where a lamp burns, and the light that runs up the road. All of it is moved by the graphics card. */
type Uniforms = ReturnType<typeof inks>["uniforms"];

const BIRD = /* glsl */ `
attribute vec3 aBird; attribute float aWing; uniform float uAir; uniform float uFlock; uniform vec3 uAround; uniform vec3 uReach; uniform float uBird; varying float vShade;
void main() {
  float turn = uFlock * 0.16 + aBird.x;
  float flap = sin(uFlock * (5.0 + aBird.z) + aBird.x * 9.0);
  // They beat their wings for a while, and then they glide.
  float beat = mix(0.32, flap * 0.85, smoothstep(-0.25, 0.35, sin(uFlock * 0.5 + aBird.x * 5.0)));
  vec3 p = position; float far = abs(p.x);
  p.y += far * beat; p.x *= 1.0 - 0.22 * abs(beat);
  vec2 way = normalize(vec2(-sin(turn) * uReach.x, cos(turn) * uReach.z));
  vec3 at = vec3(p.x * way.y + p.z * way.x, p.y, -p.x * way.x + p.z * way.y) * aBird.z * uBird;
  at += uAround + vec3(cos(turn) * uReach.x, sin(turn * 2.0 + 0.6) * uReach.y + aBird.y, sin(turn) * uReach.z);
  vShade = 0.72 + 0.28 * aWing * sign(beat + 0.2);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
}`;

/** A few birds folded from one sheet each, in a loose line round the highest roof. */
export function birds(keep: Keep, uniforms: Uniforms, count: number, around: THREE.Vector3, reach: THREE.Vector3, size: number) {
  const own = { ...uniforms, uFlock: { value: 3 }, uAround: { value: around }, uReach: { value: reach }, uBird: { value: 1 }, uPaper: { value: new THREE.Color() } };
  const [pos, bird, wing]: number[][] = [[], [], []];
  const [head, tail, tip] = [[0, 0, 1.25], [0, 0, -0.9], [1.9, 0.1, -0.5]];
  for (let i = 0; i < count; i++) {
    // Each a little behind and beside the one before it.
    const [phase, up, big] = [-0.11 * i - 0.05 * ((i * 7) % 3), ((i * 5) % 7) * 1.1 - 2.5, size * (0.8 + ((i * 3) % 5) * 0.09)];
    for (const side of [-1, 1]) for (const [x, y, z] of side < 0 ? [head, tail, tip] : [head, tip, tail]) { pos.push(x * side, y, z); bird.push(phase, up * size, big); wing.push(side); }
  }
  const made = keep(new THREE.BufferGeometry());
  made.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  made.setAttribute("aBird", new THREE.Float32BufferAttribute(bird, 3));
  made.setAttribute("aWing", new THREE.Float32BufferAttribute(wing, 1));
  const ink = keep(new THREE.ShaderMaterial({ uniforms: own, side: THREE.DoubleSide, vertexShader: BIRD, fragmentShader: "uniform vec3 uPaper; varying float vShade; void main() { gl_FragColor = vec4(uPaper * vShade, 1.0);\n#include <colorspace_fragment>\n}" }));
  const mesh = new THREE.Mesh(made, ink);
  mesh.frustumCulled = false;
  const [day, dark] = [new THREE.Color("#fff6e8"), new THREE.Color("#e2b68c")];
  return { mesh,
    /** near: how close the eye is to one house. The birds are far behind it, so they do not grow with it. */
    step(by: number, night: number, near: number) { own.uFlock.value += by; own.uBird.value = 1 - 0.6 * near; own.uPaper.value.lerpColors(day, dark, night); } };
}

const SMOKE = /* glsl */ `
attribute vec3 aPuff; uniform float uAir; uniform float uTall; varying float vThick;
void main() {
  float t = fract(uAir * 0.055 + aPuff.x);
  vec3 at = position + vec3(t * t * 15.0 + sin(uAir * 0.5 + t * 5.0 + aPuff.x * 6.0) * 1.1 * t, t * 21.0, 0.0);
  vThick = aPuff.y * smoothstep(0.0, 0.12, t) * pow(1.0 - t, 1.5);
  vec4 seen = modelViewMatrix * vec4(at, 1.0);
  gl_PointSize = length(modelMatrix[0].xyz) * (2.2 + t * 9.0) * projectionMatrix[1][1] * uTall / -seen.z;
  gl_Position = projectionMatrix * seen;
}`;
const PUFFS = 9;

/** Smoke rises from a house once a lamp burns in it: somebody is at home. vents: the chimneys, and the house each belongs to. */
export function smoke(keep: Keep, uniforms: Uniforms, spot: THREE.Texture, vents: { at: THREE.Vector3; house: number }[]) {
  const own = { ...uniforms, uTall: { value: 800 }, uSpot: { value: spot } };
  const made = keep(new THREE.BufferGeometry());
  const puff = new THREE.Float32BufferAttribute(new Float32Array(vents.length * PUFFS * 3), 3);
  made.setAttribute("position", new THREE.Float32BufferAttribute(vents.flatMap(({ at }) => Array.from({ length: PUFFS }, () => [at.x, at.y, at.z])).flat(), 3));
  made.setAttribute("aPuff", puff);
  const ink = keep(new THREE.ShaderMaterial({ uniforms: own, transparent: true, depthWrite: false, vertexShader: SMOKE, fragmentShader: "uniform sampler2D uSpot; uniform float uNight; varying float vThick; void main() { gl_FragColor = vec4(mix(vec3(0.95, 0.72, 0.5), vec3(0.62, 0.36, 0.22), uNight), texture2D(uSpot, gl_PointCoord).a * vThick);\n#include <colorspace_fragment>\n}" }));
  const points = new THREE.Points(made, ink);
  points.frustumCulled = false;
  points.renderOrder = 6;
  return {
    points,
    /** lit: whether a lamp burns in each house. */
    from(lit: (house: number) => boolean) {
      vents.forEach(({ house }, v) => { for (let i = 0; i < PUFFS; i++) puff.setXYZ(v * PUFFS + i, (i + v * 0.37) / PUFFS, lit(house) ? 0.34 : 0, 0); });
      puff.needsUpdate = true;
    },
    size(pixels: number) { own.uTall.value = pixels / 2; },
  };
}

const TAIL = 16;
/** One light that runs along a line and draws the others after it. */
export function runner(keep: Keep, spot: THREE.Texture) {
  const made = keep(new THREE.BufferGeometry());
  const at = new THREE.Float32BufferAttribute(new Float32Array(TAIL * 3), 3);
  made.setAttribute("position", at);
  made.setAttribute("aSize", new THREE.Float32BufferAttribute(Array.from({ length: TAIL }, (_, i) => (i ? 0.62 * (1 - i / TAIL) : 1)), 1));
  const own = { uSpot: { value: spot }, uTall: { value: 800 }, uShown: { value: 0 }, uSize: { value: 1 } };
  const ink = keep(new THREE.ShaderMaterial({
    uniforms: own, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: "attribute float aSize; uniform float uTall; uniform float uSize; varying float vSize; void main() { vSize = aSize; vec4 seen = modelViewMatrix * vec4(position, 1.0); gl_PointSize = uSize * aSize * projectionMatrix[1][1] * uTall / -seen.z; gl_Position = projectionMatrix * seen; }",
    fragmentShader: "uniform sampler2D uSpot; uniform float uShown; varying float vSize; void main() { float a = texture2D(uSpot, gl_PointCoord).a * uShown * vSize; gl_FragColor = vec4(mix(vec3(1.0, 0.24, 0.05), vec3(1.0, 0.74, 0.46), smoothstep(0.25, 1.0, a)) * a, a);\n#include <colorspace_fragment>\n}",
  }));
  const points = new THREE.Points(made, ink);
  points.frustumCulled = false;
  points.renderOrder = 9;
  points.visible = false;
  const light = new THREE.PointLight("#ff9a5c", 0, 10, 1);
  const v = new THREE.Vector3();
  return {
    points, light,
    size(pixels: number) { own.uTall.value = pixels / 2; },
    /** t: how far along the line the light has come. shown: how bright it is. */
    put(line: THREE.Curve<THREE.Vector3>, t: number, shown: number, size: number) {
      points.visible = shown > 0.004;
      own.uShown.value = shown;
      own.uSize.value = Math.min(13 * size, 17);
      for (let i = 0; i < TAIL; i++) { line.getPoint(clamp(t - i * 0.011 * (1 - 0.5 * smooth((t - 0.8) / 0.2)), 0, 1), v); at.setXYZ(i, v.x, v.y, v.z); }
      at.needsUpdate = true;
      line.getPoint(clamp(t, 0, 1), light.position);
      light.position.z += Math.min(5 * size, 8);
      light.distance = mix(50, 80, shown) * size;
      light.intensity = shown * 26 * size;
    },
  };
}
