import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { curves, TINTS, type Loop, type Piece, type Tint, type TintName } from "./cut";

const THICK = 0.85;
/** Card is mounted a little proud of the sheet behind it, so each one throws its own thin shadow. */
const STEP = 1.15;

export type Palette = (tint: Tint) => THREE.Color;

export function readPalette(): Palette {
  const styles = getComputedStyle(document.documentElement);
  const one = (name: TintName) => new THREE.Color(styles.getPropertyValue(TINTS[name]).trim());
  return (tint) => (typeof tint === "string" ? one(tint) : one(tint[0]).convertLinearToSRGB().lerp(one(tint[1]).convertLinearToSRGB(), tint[2]).convertSRGBToLinear());
}

function trace(path: THREE.Path, loop: Loop) {
  path.moveTo(loop[0][0], loop[0][1]);
  for (const c of curves(loop)) path.bezierCurveTo(...c);
  return path;
}
const inside = (x: number, y: number, loop: Loop) => {
  let odd = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [[ax, ay], [bx, by]] = [loop[i], loop[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
};

function cutOut(piece: Piece, palette: Palette): THREE.BufferGeometry[] {
  const face = palette(piece.tint);
  // The cut edge shows the pale heart of the card.
  const edge = face.clone().lerp(palette("sheet"), 0.42);
  return piece.cut.map((loop) => {
    const shape = trace(new THREE.Shape(), loop) as THREE.Shape;
    for (const hole of piece.holes ?? []) if (inside(hole[0][0], hole[0][1], loop)) shape.holes.push(trace(new THREE.Path(), hole));
    const xs = loop.map((p) => p[0]);
    const small = Math.max(...xs) - Math.min(...xs) < 7;
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: THICK, bevelEnabled: false, curveSegments: small ? 2 : 6 });
    geometry.translate(0, 0, (piece.over ?? 0) * STEP);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (const { start, count, materialIndex } of geometry.groups) {
      const c = materialIndex === 0 ? face : edge;
      for (let i = start; i < start + count; i++) c.toArray(colors, i * 3);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.clearGroups();
    return geometry;
  });
}

/** All the card of one kind as one mesh's geometry. */
export function cutAll(pieces: Piece[], palette: Palette): THREE.BufferGeometry | null {
  const parts = pieces.flatMap((p) => cutOut(p, palette));
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

const ITEMS = ["position", "normal", "uv", "color"] as const;

/** Keeps the side of a geometry where axis * sign is not negative, cutting the triangles that cross. */
export function trim(source: THREE.BufferGeometry, axis: 0 | 1, sign: 1 | -1): THREE.BufferGeometry {
  const from = ITEMS.map((name) => source.attributes[name] as THREE.BufferAttribute);
  const out: number[][] = ITEMS.map(() => []);
  const side = (i: number) => from[0].getComponent(i, axis) * sign;
  const keep = (a: number, b: number, share: number) =>
    from.forEach((item, k) => {
      for (let c = 0; c < item.itemSize; c++) out[k].push(item.getComponent(a, c) * (1 - share) + item.getComponent(b, c) * share);
    });
  for (let t = 0; t < from[0].count; t += 3) {
    const corners: [number, number, number][] = [];
    for (let k = 0; k < 3; k++) {
      const [a, b] = [t + k, t + ((k + 1) % 3)];
      const [da, db] = [side(a), side(b)];
      if (da >= 0) corners.push([a, a, 0]);
      if (da >= 0 !== db >= 0) corners.push([a, b, da / (da - db)]);
    }
    for (let k = 1; k + 1 < corners.length; k++) for (const c of [corners[0], corners[k], corners[k + 1]]) keep(...c);
  }
  const result = new THREE.BufferGeometry();
  ITEMS.forEach((name, k) => result.setAttribute(name, new THREE.Float32BufferAttribute(out[k], from[k].itemSize)));
  return result;
}

/** The tooth of heavy paper, as light and dark and as height. */
export function paperGrain(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ink = canvas.getContext("2d")!;
  ink.fillStyle = "#f7f7f7";
  ink.fillRect(0, 0, size, size);
  let s = 7;
  const roll = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5200; i++) {
    const a = roll() * Math.PI;
    const [x, y, l] = [roll() * size, roll() * size, 1 + roll() * 5];
    ink.strokeStyle = roll() > 0.5 ? `rgb(255 255 255 / ${roll() * 0.5})` : `rgb(150 140 130 / ${roll() * 0.13})`;
    ink.lineWidth = 0.5 + roll() * 0.7;
    ink.beginPath();
    ink.moveTo(x, y);
    ink.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ink.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.setScalar(1 / 46);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A soft round spot, for dust and for the light around a flame. */
export function softSpot(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ink = canvas.getContext("2d")!;
  const fade = ink.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 10; i++) fade.addColorStop(i / 10, `rgb(255 255 255 / ${(1 - i / 10) ** 2.2})`);
  ink.fillStyle = fade;
  ink.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}
