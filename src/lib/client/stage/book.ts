import * as THREE from "three";
import { pathOf, type Piece, type Tint } from "./cut";
import type { Palette } from "./paper";

export const PAGE = { wide: 100, deep: 106 };
const BOARD = 2;
/** Pages on each side of the opening. Equal, so the open book lies level. */
const HALF = 5;

export interface Binding { title: string; author: string; lang: string; lines: string[]; cloth: Tint; emblem: Piece[] }

export interface BoundBook {
  object: THREE.Group;
  textures: THREE.Texture[];
  set(leftAngle: number, leafAngle: number | null): void;
  dispose(): void;
}

function slab(x0: number, x1: number, deep: number, thick: number, round: number): THREE.BufferGeometry {
  const [d, r] = [deep / 2, round];
  // Only the corners away from the fold are rounded.
  const out = Math.abs(x1) > Math.abs(x0) ? x1 : x0;
  const fold = out === x1 ? x0 : x1;
  const s = Math.sign(out - fold);
  const shape = new THREE.Shape();
  shape.moveTo(fold, -d);
  shape.lineTo(out - r * s, -d);
  shape.quadraticCurveTo(out, -d, out, -d + r);
  shape.lineTo(out, d - r);
  shape.quadraticCurveTo(out, d, out - r * s, d);
  shape.lineTo(fold, d);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 5 });
  return geometry.rotateX(-Math.PI / 2);
}

function paint(wide: number, high: number, scale: number, draw: (ink: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(wide * scale);
  canvas.height = Math.round(high * scale);
  const ink = canvas.getContext("2d")!;
  ink.scale(canvas.width / wide, canvas.height / high);
  draw(ink);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function wrap(ink: CanvasRenderingContext2D, text: string, wide: number, limit = Infinity): string[] {
  const rows: string[] = [];
  let row = "";
  for (const word of text.split(" ")) {
    if (row && ink.measureText(`${row} ${word}`).width > wide) {
      rows.push(row);
      if (rows.length >= limit) return rows;
      row = word;
    } else row = row ? `${row} ${word}` : word;
  }
  return row ? [...rows, row] : rows;
}

/** Yields between each painted canvas and mesh step so callers can slice book setup across frames. */
export function* bindBookSteps(
  binding: Binding,
  palette: Palette,
  grain: THREE.Texture,
  owned: { dispose(): void }[],
): Generator<void, BoundBook> {
  const css = (tint: Tint) => `#${palette(tint).getHexString()}`;
  const book = getComputedStyle(document.body).getPropertyValue("--book");
  const dpr = typeof devicePixelRatio === "number" ? Math.min(devicePixelRatio, 2) : 1;
  // Open pages lie nearly flat under the pop-ups, so a smaller canvas matches their on-screen size.
  const pageScale = dpr > 1 ? 512 / 820 : 0.5;
  const coverScale = Math.max(0.625, dpr / 2);

  const cloth = new THREE.MeshStandardMaterial({ color: palette(binding.cloth), roughness: 0.92, bumpMap: grain, bumpScale: 1.4 });
  const block = new THREE.MeshStandardMaterial({ color: palette(["sheet", "l2", 0.3]), roughness: 1 });
  owned.push(cloth, block);
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
    owned.push(geometry);
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  const printed = (side: 1 | -1, from: number) => {
    const texture = paint(820, 870, pageScale, (ink) => {
      ink.fillStyle = css("sheet");
      ink.fillRect(0, 0, 820, 870);
      const gutter = ink.createLinearGradient(side > 0 ? 0 : 820, 0, side > 0 ? 130 : 690, 0);
      gutter.addColorStop(0, "rgb(86 48 24 / 0.34)");
      gutter.addColorStop(0.3, "rgb(86 48 24 / 0.1)");
      gutter.addColorStop(1, "rgb(86 48 24 / 0)");
      ink.fillStyle = css(["l2", "l3", 0.7]);
      ink.font = `400 25px ${book}`;
      const rows = wrap(ink, [...binding.lines.slice(from), ...binding.lines.slice(0, from)].join(" "), 620, 16);
      rows.forEach((row, i) => ink.fillText(row, 100, 90 + i * 46));
      ink.fillStyle = gutter;
      ink.fillRect(0, 0, 820, 870);
    });
    const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 1 });
    owned.push(texture, material);
    const plane = mesh(new THREE.PlaneGeometry(PAGE.wide, PAGE.deep).rotateX(-Math.PI / 2).translate((side * PAGE.wide) / 2, 0.02, 0), material);
    plane.castShadow = false;
    return { plane, material, texture };
  };

  const first = printed(-1, 0);
  yield;
  const second = printed(1, Math.floor(binding.lines.length / 2));
  yield;

  const face = paint(860, 936, coverScale, (ink) => {
    ink.fillStyle = css(binding.cloth);
    ink.fillRect(0, 0, 860, 936);
    const hinge = ink.createLinearGradient(0, 0, 92, 0);
    hinge.addColorStop(0, "rgb(20 8 4 / 0.34)");
    hinge.addColorStop(0.42, "rgb(20 8 4 / 0.05)");
    hinge.addColorStop(0.66, "rgb(20 8 4 / 0.36)");
    hinge.addColorStop(1, "rgb(20 8 4 / 0)");
    ink.fillStyle = hinge;
    ink.fillRect(0, 0, 92, 936);
    ink.strokeStyle = ink.fillStyle = css("l1");
    ink.lineWidth = 2.5;
    ink.strokeRect(124, 50, 684, 836);
    ink.textAlign = "center";
    const latin = binding.lang === "en";
    let size = latin ? 108 : 124;
    ink.font = `300 ${size}px ${book}`;
    const widest = Math.max(...binding.title.split(" ").map((w) => ink.measureText(w).width));
    size = Math.min(size, (size * 590) / widest);
    ink.font = `300 ${size}px ${book}`;
    const rows = wrap(ink, binding.title, 600);
    rows.forEach((row, i) => ink.fillText(row, 466, 214 + i * size * 1.06));
    ink.font = `${latin ? "italic 400" : "400"} 42px ${book}`;
    ink.fillText(binding.author, 466, 818);
    ink.save();
    ink.translate(466, 540);
    ink.scale(7, -7);
    for (const piece of binding.emblem) {
      ink.fillStyle = css(piece.tint);
      ink.fill(new Path2D(pathOf([...piece.cut, ...(piece.holes ?? [])])), piece.holes ? "evenodd" : "nonzero");
    }
    ink.restore();
  });
  const cover = new THREE.MeshStandardMaterial({ map: face, roughness: 0.9, bumpMap: grain, bumpScale: 1.2 });
  owned.push(face, cover);
  yield;

  const left = new THREE.Group();
  const right = new THREE.Group();
  right.add(mesh(slab(0, PAGE.wide, PAGE.deep, HALF, 2).translate(0, -HALF, 0), block), mesh(slab(-1, PAGE.wide + 4, PAGE.deep + 7, BOARD, 3).translate(0, -HALF - BOARD, 0), cloth), second.plane);
  left.add(mesh(slab(0, -PAGE.wide, PAGE.deep, HALF, 2).translate(0, -HALF, 0), block), mesh(slab(1, -PAGE.wide - 4, PAGE.deep + 7, BOARD, 3).translate(0, -HALF - BOARD, 0), cloth), first.plane);

  const high = HALF + BOARD + 0.04;
  // Laid out as it lies on the shut book, then turned over with the board.
  left.add(mesh(new THREE.PlaneGeometry(PAGE.wide + 2, PAGE.deep + 5).rotateX(-Math.PI / 2).translate(PAGE.wide / 2 + 2, high, 0).rotateZ(Math.PI), cover));

  const thick = (HALF + BOARD) * 2;
  const spine = mesh(new THREE.BoxGeometry(thick, 1.6, PAGE.deep + 6.8), cloth);
  const spineHolder = new THREE.Group();
  spineHolder.add(spine);

  const leaf = new THREE.Group();
  const back = mesh(new THREE.PlaneGeometry(PAGE.wide, PAGE.deep).rotateX(Math.PI / 2).translate(PAGE.wide / 2, -0.02, 0), first.material);
  const front = mesh(new THREE.PlaneGeometry(PAGE.wide, PAGE.deep).rotateX(-Math.PI / 2).translate(PAGE.wide / 2, 0.02, 0), second.material);
  leaf.add(front, back);

  const whole = new THREE.Group();
  whole.add(right, left, spineHolder, leaf);
  return {
    object: whole,
    textures: [first.texture, second.texture, face],
    /** Both angles from the right-hand page: the left half of the book, and the leaf being turned if there is one. */
    set(leftAngle: number, leafAngle: number | null) {
      left.rotation.z = leftAngle - Math.PI;
      const shut = 1 - leftAngle / Math.PI;
      spineHolder.rotation.z = -shut * (Math.PI / 2);
      // Flat under the open book, and standing against the edges of the shut one.
      spine.position.y = -(HALF + BOARD / 2) * (1 - shut) - 1.8 * shut;
      leaf.visible = leafAngle !== null;
      if (leafAngle !== null) leaf.rotation.z = leafAngle;
    },
    dispose: () => owned.forEach((o) => o.dispose()),
  };
}

/** The book itself: two boards in cloth, two blocks of pages with the story printed on them, and one leaf to turn. */
export function bindBook(binding: Binding, palette: Palette, grain: THREE.Texture): BoundBook {
  const owned: { dispose(): void }[] = [];
  const gen = bindBookSteps(binding, palette, grain, owned);
  let step = gen.next();
  while (!step.done) step = gen.next();
  return step.value;
}
