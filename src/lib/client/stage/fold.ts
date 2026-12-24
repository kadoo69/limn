import * as THREE from "three";

/** How far each wing of a wide sheet sweeps back from square, in radians. This is what makes it stand as the pages part. */
const SWEEP = (9 * Math.PI) / 180;
const FLAT = 0.012;

/** Angles are measured from the right-hand page lying flat: 0 is flat on the right, PI is flat on the left. */
export interface Pages { left: number; right: number }

const [x, y, z, l, r] = Array.from({ length: 5 }, () => new THREE.Vector3());

/**
 * A V-fold: two wings glued to two pages, joined at a crease over the fold. The crease has to be square to both
 * glued edges, so it lies flat when the book is shut and stands straight up when it is open. Nothing is animated by hand.
 */
export function foldLayer(left: THREE.Object3D, right: THREE.Object3D, at: number, pages: Pages) {
  const gap = Math.max(FLAT, pages.left - pages.right);
  const a = pages.right + gap;
  r.set(Math.cos(pages.right) * Math.cos(SWEEP), Math.sin(pages.right) * Math.cos(SWEEP), -Math.sin(SWEEP));
  l.set(Math.cos(a) * Math.cos(SWEEP), Math.sin(a) * Math.cos(SWEEP), -Math.sin(SWEEP));
  y.crossVectors(r, l).normalize();
  z.crossVectors(r, y);
  right.matrix.makeBasis(r, y, z).setPosition(0, 0, at);
  x.copy(l).negate();
  z.crossVectors(x, y);
  left.matrix.makeBasis(x, y, z).setPosition(0, 0, at);
}

const page = new THREE.Matrix4();
const local = new THREE.Matrix4();
const turn = new THREE.Matrix4();

/** A figure with its foot on one page. up runs from 0, lying on the paper, to 1, standing. */
export function foldStand(object: THREE.Object3D, at: { x: number; y: number; z: number }, pages: Pages, up: number, lean: number, scale: number) {
  const angle = at.x < 0 ? pages.left - Math.PI : pages.right;
  page.makeRotationZ(angle);
  // Tall things at the back lie towards the reader and those in front lie away, so all of them stay inside the shut book.
  const lie = (1 - up) * (Math.PI / 2) * (at.z < -8 ? 1 : -1);
  object.matrix.copy(page).multiply(local.makeTranslation(at.x, 0, at.z)).multiply(turn.makeRotationX(lie)).multiply(local.makeTranslation(0, at.y, 0)).multiply(turn.makeRotationZ(lean)).multiply(turn.makeScale(scale, scale, scale));
}

/** How far the standing figures are up for how far the pages have parted. */
export function riseOf(pages: Pages): number {
  const open = (pages.left - pages.right) / Math.PI;
  const t = Math.min(1, Math.max(0, (open - 0.25) / 0.75));
  return t * t * (3 - 2 * t);
}
