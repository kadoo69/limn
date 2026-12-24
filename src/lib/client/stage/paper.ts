import * as THREE from "three";
import { curves, TINTS, type Loop, type Piece, type Tint, type TintName } from "./cut";

const THICK = 0.85;
/** Card is mounted a little proud of the sheet behind it, so each one throws its own thin shadow. */
const STEP = 1.15;

export type Palette = (tint: Tint) => THREE.Color;

export function readPalette(): Palette {
  const styles = getComputedStyle(document.documentElement);
  const base = {} as Record<TintName, THREE.Color>;
  for (const name of Object.keys(TINTS) as TintName[]) base[name] = new THREE.Color(styles.getPropertyValue(TINTS[name]).trim());
  const one = (name: TintName) => base[name].clone();
  return (tint) => (typeof tint === "string" ? one(tint) : one(tint[0]).convertLinearToSRGB().lerp(one(tint[1]).convertLinearToSRGB(), tint[2]).convertSRGBToLinear());
}

const inside = (x: number, y: number, loop: Loop) => {
  let odd = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [[ax, ay], [bx, by]] = [loop[i], loop[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
};

interface Chunk {
  pos: Float32Array;
  norm: Float32Array | null;
  uv: Float32Array | null;
  col: Float32Array | null;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Samples a cut loop into 2D polygon points, skipping redundant subdivisions on straight edges. */
function sampleLoop(loop: Loop, segments: number): THREE.Vector2[] {
  const segs = curves(loop);
  const pts: THREE.Vector2[] = [];
  const push = (x: number, y: number) => {
    const prev = pts[pts.length - 1];
    if (prev) {
      const [dx, dy] = [x - prev.x, y - prev.y];
      const scale = Math.max(Math.abs(x), Math.abs(y), Math.abs(prev.x), Math.abs(prev.y));
      if (dx * dx + dy * dy <= 1e-20 * scale * scale) return;
    }
    pts.push(new THREE.Vector2(x, y));
  };
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    const [c0, c1, c2, c3, x3, y3] = segs[i];
    // Two sharp corners form a straight edge; one segment matches six collinear ones.
    if (a[2] && b[2]) {
      push(a[0], a[1]);
      continue;
    }
    const [x0, y0] = a;
    for (let d = 0; d < segments; d++) {
      const t = d / segments;
      const k = 1 - t;
      const [w0, w1, w2, w3] = [k * k * k, 3 * k * k * t, 3 * k * t * t, t * t * t];
      push(w0 * x0 + w1 * c0 + w2 * c2 + w3 * x3, w0 * y0 + w1 * c1 + w2 * c3 + w3 * y3);
    }
  }
  while (pts.length > 1) {
    const [first, last] = [pts[0], pts[pts.length - 1]];
    const [dx, dy] = [first.x - last.x, first.y - last.y];
    const scale = Math.max(Math.abs(first.x), Math.abs(first.y), Math.abs(last.x), Math.abs(last.y));
    if (dx * dx + dy * dy <= 1e-20 * scale * scale) pts.pop();
    else break;
  }
  return pts;
}

/**
 * Extrudes one flat card loop directly into typed arrays.
 * Skips ExtrudeGeometry's unused bevel math, per-triangle normal cross products, and lit-mesh normals.
 */
function extrudeLoop(
  loop: Loop,
  pieceHoles: Loop[] | undefined,
  face: THREE.Color,
  edge: THREE.Color,
  z0: number,
  shaded: boolean,
  aboveGround = false,
): Chunk | null {
  let [spanMin, spanMax] = [Infinity, -Infinity];
  for (const p of loop) {
    if (p[0] < spanMin) spanMin = p[0];
    if (p[0] > spanMax) spanMax = p[0];
  }
  const curveSegments = spanMax - spanMin < 7 ? 2 : 6;
  const contour = sampleLoop(loop, curveSegments);
  if (contour.length < 3) return null;

  let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < contour.length; i++) {
    const { x, y } = contour[i];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (aboveGround && maxY < 0) return null;

  if (!THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
  const holes: THREE.Vector2[][] = [];
  if (pieceHoles) {
    for (const hole of pieceHoles) {
      if (!inside(hole[0][0], hole[0][1], loop)) continue;
      const sampled = sampleLoop(hole, curveSegments);
      if (sampled.length < 3) continue;
      if (THREE.ShapeUtils.isClockWise(sampled)) sampled.reverse();
      holes.push(sampled);
    }
  }

  const faces = THREE.ShapeUtils.triangulateShape(contour, holes);
  const verts = contour.slice();
  let sideEdges = contour.length;
  for (const h of holes) {
    for (let i = 0; i < h.length; i++) {
      const v = h[i];
      verts.push(v);
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
    }
    sideEdges += h.length;
  }

  const count = (faces.length * 2 + sideEdges * 2) * 3;
  const pos = new Float32Array(count * 3);
  const norm = shaded ? new Float32Array(count * 3) : null;
  const uv = shaded ? new Float32Array(count * 2) : null;
  const col = new Float32Array(count * 3);
  const z1 = z0 + THICK;
  const [fr, fg, fb] = [face.r, face.g, face.b];
  const [er, eg, eb] = [edge.r, edge.g, edge.b];
  let [p, u] = [0, 0];

  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, ux: number, uy: number, r: number, g: number, b: number) => {
    pos[p] = x;
    pos[p + 1] = y;
    pos[p + 2] = z;
    col[p] = r;
    col[p + 1] = g;
    col[p + 2] = b;
    if (norm && uv) {
      norm[p] = nx;
      norm[p + 1] = ny;
      norm[p + 2] = nz;
      uv[u] = ux;
      uv[u + 1] = uy;
      u += 2;
    }
    p += 3;
  };

  for (let i = 0; i < faces.length; i++) {
    const [ia, ib, ic] = faces[i];
    const [va, vb, vc] = [verts[ia], verts[ib], verts[ic]];
    put(vc.x, vc.y, z0, 0, 0, -1, vc.x, vc.y, fr, fg, fb);
    put(vb.x, vb.y, z0, 0, 0, -1, vb.x, vb.y, fr, fg, fb);
    put(va.x, va.y, z0, 0, 0, -1, va.x, va.y, fr, fg, fb);
  }
  for (let i = 0; i < faces.length; i++) {
    const [ia, ib, ic] = faces[i];
    const [va, vb, vc] = [verts[ia], verts[ib], verts[ic]];
    put(va.x, va.y, z1, 0, 0, 1, va.x, va.y, fr, fg, fb);
    put(vb.x, vb.y, z1, 0, 0, 1, vb.x, vb.y, fr, fg, fb);
    put(vc.x, vc.y, z1, 0, 0, 1, vc.x, vc.y, fr, fg, fb);
  }

  const addWall = (ring: THREE.Vector2[]) => {
    for (let i = ring.length - 1; i >= 0; i--) {
      const a = ring[i];
      const b = ring[i === 0 ? ring.length - 1 : i - 1];
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const len = Math.hypot(dx, dy);
      const [nx, ny] = len > 0 ? [dy / len, -dx / len] : [0, 0];
      const horiz = Math.abs(a.y - b.y) < Math.abs(a.x - b.x);
      const [ua, ub] = horiz ? [a.x, b.x] : [a.y, b.y];
      const v1 = 1 - THICK;
      put(a.x, a.y, z0, nx, ny, 0, ua, 1, er, eg, eb);
      put(b.x, b.y, z0, nx, ny, 0, ub, 1, er, eg, eb);
      put(a.x, a.y, z1, nx, ny, 0, ua, v1, er, eg, eb);
      put(b.x, b.y, z0, nx, ny, 0, ub, 1, er, eg, eb);
      put(b.x, b.y, z1, nx, ny, 0, ub, v1, er, eg, eb);
      put(a.x, a.y, z1, nx, ny, 0, ua, v1, er, eg, eb);
    }
  };
  addWall(contour);
  for (const h of holes) addWall(h);

  return { pos, norm, uv, col, minX, maxX, minY, maxY };
}

function clipBuffers(
  pos: ArrayLike<number>,
  norm: ArrayLike<number> | null,
  uv: ArrayLike<number> | null,
  col: ArrayLike<number> | null,
  axis: 0 | 1,
  sign: 1 | -1,
): Chunk | null {
  const outPos: number[] = [];
  const outNorm: number[] | null = norm ? [] : null;
  const outUv: number[] | null = uv ? [] : null;
  const outCol: number[] | null = col ? [] : null;

  const pushVert = (a: number, b: number, share: number) => {
    const [ia, ib] = [a * 3, b * 3];
    const inv = 1 - share;
    outPos.push(pos[ia] * inv + pos[ib] * share, pos[ia + 1] * inv + pos[ib + 1] * share, pos[ia + 2] * inv + pos[ib + 2] * share);
    if (outNorm && norm) outNorm.push(norm[ia] * inv + norm[ib] * share, norm[ia + 1] * inv + norm[ib + 1] * share, norm[ia + 2] * inv + norm[ib + 2] * share);
    if (outUv && uv) {
      const [ua, ub] = [a * 2, b * 2];
      outUv.push(uv[ua] * inv + uv[ub] * share, uv[ua + 1] * inv + uv[ub + 1] * share);
    }
    if (outCol && col) outCol.push(col[ia] * inv + col[ib] * share, col[ia + 1] * inv + col[ib + 1] * share, col[ia + 2] * inv + col[ib + 2] * share);
  };
  const copyVert = (a: number) => {
    const i = a * 3;
    outPos.push(pos[i], pos[i + 1], pos[i + 2]);
    if (outNorm && norm) outNorm.push(norm[i], norm[i + 1], norm[i + 2]);
    if (outUv && uv) {
      const u = a * 2;
      outUv.push(uv[u], uv[u + 1]);
    }
    if (outCol && col) outCol.push(col[i], col[i + 1], col[i + 2]);
  };

  const count = pos.length / 3;
  const ds = [0, 0, 0];
  const ca = [0, 0, 0, 0];
  const cb = [0, 0, 0, 0];
  const cs = [0, 0, 0, 0];

  for (let t = 0; t < count; t += 3) {
    const d0 = pos[t * 3 + axis] * sign;
    const d1 = pos[(t + 1) * 3 + axis] * sign;
    const d2 = pos[(t + 2) * 3 + axis] * sign;
    if (d0 < 0 && d1 < 0 && d2 < 0) continue;
    if (d0 >= 0 && d1 >= 0 && d2 >= 0) {
      copyVert(t);
      copyVert(t + 1);
      copyVert(t + 2);
      continue;
    }
    ds[0] = d0;
    ds[1] = d1;
    ds[2] = d2;
    let n = 0;
    for (let k = 0; k < 3; k++) {
      const k2 = (k + 1) % 3;
      const [a, b] = [t + k, t + k2];
      const [da, db] = [ds[k], ds[k2]];
      if (da >= 0) {
        ca[n] = a;
        cb[n] = a;
        cs[n] = 0;
        n++;
      }
      if ((da >= 0) !== (db >= 0)) {
        ca[n] = a;
        cb[n] = b;
        cs[n] = da / (da - db);
        n++;
      }
    }
    for (let k = 1; k + 1 < n; k++) {
      pushVert(ca[0], cb[0], cs[0]);
      pushVert(ca[k], cb[k], cs[k]);
      pushVert(ca[k + 1], cb[k + 1], cs[k + 1]);
    }
  }
  if (outPos.length === 0) return null;
  return {
    pos: new Float32Array(outPos),
    norm: outNorm ? new Float32Array(outNorm) : null,
    uv: outUv ? new Float32Array(outUv) : null,
    col: outCol ? new Float32Array(outCol) : null,
    minX: 0,
    maxX: 0,
    minY: 0,
    maxY: 0,
  };
}

function joinChunks(chunks: Chunk[]): THREE.BufferGeometry | null {
  if (chunks.length === 0) return null;
  let verts = 0;
  for (const c of chunks) verts += c.pos.length / 3;
  if (verts === 0) return null;
  const shaded = chunks[0].norm !== null;
  const hasColor = chunks[0].col !== null;
  const pos = new Float32Array(verts * 3);
  const norm = shaded ? new Float32Array(verts * 3) : null;
  const uv = shaded ? new Float32Array(verts * 2) : null;
  const col = hasColor ? new Float32Array(verts * 3) : null;
  let [p, u] = [0, 0];
  for (const c of chunks) {
    pos.set(c.pos, p);
    if (norm && c.norm) norm.set(c.norm, p);
    if (uv && c.uv) uv.set(c.uv, u);
    if (col && c.col) col.set(c.col, p);
    p += c.pos.length;
    u += (c.pos.length / 3) * 2;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  if (norm && uv) {
    geometry.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  }
  if (col) geometry.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geometry;
}

/** Yields once per cut loop so callers can slice geometry work across frames. */
export function* cutAllSteps(pieces: Piece[], palette: Palette, shaded = true): Generator<void, THREE.BufferGeometry | null> {
  const sheet = palette("sheet");
  const chunks: Chunk[] = [];
  for (const piece of pieces) {
    const face = palette(piece.tint);
    // The cut edge shows the pale heart of the card.
    const edge = face.clone().lerp(sheet, 0.42);
    const z0 = (piece.over ?? 0) * STEP;
    for (const loop of piece.cut) {
      const chunk = extrudeLoop(loop, piece.holes, face, edge, z0, shaded);
      if (chunk) chunks.push(chunk);
      yield;
    }
  }
  return joinChunks(chunks);
}

/** Cuts a wide sheet once, trims at the ground, and splits at the fold without triangulating twice. */
export function* cutLayerSteps(
  pieces: Piece[],
  palette: Palette,
  shaded = true,
): Generator<void, { left: THREE.BufferGeometry | null; right: THREE.BufferGeometry | null }> {
  const sheet = palette("sheet");
  const left: Chunk[] = [];
  const right: Chunk[] = [];
  for (const piece of pieces) {
    const face = palette(piece.tint);
    const edge = face.clone().lerp(sheet, 0.42);
    const z0 = (piece.over ?? 0) * STEP;
    for (const loop of piece.cut) {
      let chunk = extrudeLoop(loop, piece.holes, face, edge, z0, shaded, true);
      if (chunk) {
        const { minX, maxX, minY } = chunk;
        if (minY < 0) chunk = clipBuffers(chunk.pos, chunk.norm, chunk.uv, chunk.col, 1, 1);
        if (chunk) {
          if (maxX < 0) left.push(chunk);
          else if (minX > 0) right.push(chunk);
          else {
            const l = clipBuffers(chunk.pos, chunk.norm, chunk.uv, chunk.col, 0, -1);
            const r = clipBuffers(chunk.pos, chunk.norm, chunk.uv, chunk.col, 0, 1);
            if (l) left.push(l);
            if (r) right.push(r);
          }
        }
      }
      yield;
    }
  }
  return { left: joinChunks(left), right: joinChunks(right) };
}

/** All the card of one kind as one mesh's geometry. */
export function cutAll(pieces: Piece[], palette: Palette): THREE.BufferGeometry | null {
  const gen = cutAllSteps(pieces, palette, true);
  let step = gen.next();
  while (!step.done) step = gen.next();
  return step.value;
}

/** Keeps the side of a geometry where axis * sign is not negative, cutting the triangles that cross. */
export function trim(source: THREE.BufferGeometry, axis: 0 | 1, sign: 1 | -1): THREE.BufferGeometry {
  const pos = source.attributes.position as THREE.BufferAttribute;
  const norm = source.attributes.normal as THREE.BufferAttribute | undefined;
  const uv = source.attributes.uv as THREE.BufferAttribute | undefined;
  const col = source.attributes.color as THREE.BufferAttribute | undefined;
  const clipped = clipBuffers(pos.array, norm?.array ?? null, uv?.array ?? null, col?.array ?? null, axis, sign);
  const result = new THREE.BufferGeometry();
  result.setAttribute("position", new THREE.BufferAttribute(clipped?.pos ?? new Float32Array(0), 3));
  if (norm) result.setAttribute("normal", new THREE.BufferAttribute(clipped?.norm ?? new Float32Array(0), 3));
  if (uv) result.setAttribute("uv", new THREE.BufferAttribute(clipped?.uv ?? new Float32Array(0), 2));
  if (col) result.setAttribute("color", new THREE.BufferAttribute(clipped?.col ?? new Float32Array(0), 3));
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
  // Batching fibres by shade and width replaces 5,200 separate stroke calls and colour parses with 16.
  const bands = 4;
  const widths = [0.68, 1.02];
  const styles = [
    ...Array.from({ length: bands }, (_, b) => `rgb(255 255 255 / ${((b + 0.5) / bands) * 0.5})`),
    ...Array.from({ length: bands }, (_, b) => `rgb(150 140 130 / ${((b + 0.5) / bands) * 0.13})`),
  ];
  const paths = Array.from({ length: styles.length * widths.length }, () => new Path2D());
  for (let i = 0; i < 5200; i++) {
    const a = roll() * Math.PI;
    const [x, y, l] = [roll() * size, roll() * size, 1 + roll() * 5];
    const light = roll() > 0.5;
    const band = Math.min(bands - 1, Math.floor(roll() * bands));
    const wide = roll() > 0.5 ? 1 : 0;
    const path = paths[((light ? 0 : bands) + band) * widths.length + wide];
    path.moveTo(x, y);
    path.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
  }
  for (let i = 0; i < styles.length; i++) {
    ink.strokeStyle = styles[i];
    for (let w = 0; w < widths.length; w++) {
      ink.lineWidth = widths[w];
      ink.stroke(paths[i * widths.length + w]);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.setScalar(1 / 46);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A soft round spot, for dust and for the light around a flame. */
export function softSpot(): THREE.CanvasTexture {
  const size = 64;
  const half = size / 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ink = canvas.getContext("2d")!;
  const fade = ink.createRadialGradient(half, half, 0, half, half, half);
  for (let i = 0; i <= 10; i++) fade.addColorStop(i / 10, `rgb(255 255 255 / ${(1 - i / 10) ** 2.2})`);
  ink.fillStyle = fade;
  ink.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}
