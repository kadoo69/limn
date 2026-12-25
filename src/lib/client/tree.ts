import type { BookGraph } from "@/lib/types";
import { arrangeRows, taper } from "./mapLayout";

/** One idea on the tree. x and y are the middle of its paper leaf. */
export interface Leaf { id: string; x: number; y: number; tilt: number }
/** One length of branch. `tip` is the idea it reaches, and `from` the one it grows out of, or null for the trunk. */
export interface Branch { key: string; from: string | null; tip: string; shape: string }
/** A small unnamed leaf that only fills the crown. */
export interface Sprig { x: number; y: number; turn: number; size: number }
export interface Tree { width: number; height: number; leaf: number; leaves: Leaf[]; branches: Branch[]; sprigs: Sprig[] }

const TALL = 78;
const TRUNK = 112;
/** The stem all boughs share before they part. */
const STEM = 46;
/** Leaves on a bough are cut a little narrower, so the wood shows between them. */
const BOUGH_LEAF = 150;
type Point = [number, number];

/** A bend from one point up to another, leaving and arriving upright. One that starts in the book rises along the stem first. */
const bend = ([ax, foot]: Point, [bx, by]: Point, stem = 0) => {
  const ay = foot - stem;
  const lift = (ay - by) * 0.56;
  return { stem, d: `M${ax} ${foot} L${ax} ${ay} C${ax} ${ay - lift} ${bx} ${by + lift} ${bx} ${by}`, at: (t: number): Point => {
    const u = 1 - t;
    const mix = (a: number, b: number, c: number, d: number) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
    return [mix(ax, ax, bx, bx), mix(ay, ay - lift, by + lift, by)];
  } };
};

/** Where a branch passes one height. */
const nearest = (line: ReturnType<typeof bend>, y: number): Point =>
  [...Array(40)].map((_, k) => line.at(k / 39)).reduce((a, b) => (Math.abs(b[1] - y) < Math.abs(a[1] - y) ? b : a));

/** The ideas of a chapter as a tree standing on the open book. Where the links were checked, an idea grows out of the ones it rests on. Everywhere else each part is one bough. */
export function growTree(book: BookGraph, parts: string[][], width: number): Tree {
  const narrow = width < 620;
  const leaf = narrow ? Math.min(168, (width - 14) / 2) : 164;
  const known = new Set(book.nodes.map((n) => n.id));
  const seen = new Set<string>();
  const groups = parts
    .map((ids) => ids.filter((id) => {
      if (!known.has(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    }))
    .filter((ids) => ids.length > 0);
  const stray = book.nodes.map((n) => n.id).filter((id) => !seen.has(id));
  if (stray.length > 0) groups.push(stray);
  if (book.sourceType === "sample" && book.edges.length > 0) return linked(book, width, leaf, narrow);
  if (groups.length === 0) return { width, height: TRUNK, leaf, leaves: [], branches: [], sprigs: [] };
  if (!narrow && groups.length > 1 && width / groups.length >= BOUGH_LEAF * 2 + 40) return boughs(groups, width, BOUGH_LEAF);
  return climbing(groups.flat(), width, Math.min(leaf, (width - 44) / 2));
}

function linked(book: BookGraph, width: number, leaf: number, narrow: boolean): Tree {
  const columns = narrow ? 2 : Math.max(3, Math.min(5, Math.floor((width + 20) / (leaf + 20))));
  const rows = arrangeRows(book, columns);
  const gap = narrow ? 40 : rows.length > 5 ? 48 : 60;
  const height = rows.length * (TALL + gap) + TRUNK;
  const spots = new Map<string, Point>();
  rows.forEach((row, r) => {
    const step = Math.min(width / row.length, narrow ? width / 2 : leaf + 74);
    row.forEach((id, i) => {
      const off = (i - (row.length - 1) / 2) * step;
      // The outer leaves of a row hang a little, as they would on a crown, and the same on both sides.
      const hang = narrow ? 0 : Math.min(26, (off / width) ** 2 * 190);
      spots.set(id, [width / 2 + off, height - TRUNK - r * (TALL + gap) - TALL / 2 + hang]);
    });
  });
  const above = new Map(book.nodes.map((n) => [n.id, book.edges.filter((e) => e.from === n.id).map((e) => e.to)]));
  const load = (id: string, seen = new Set<string>()): number => {
    if (seen.has(id)) return seen.size;
    seen.add(id);
    above.get(id)?.forEach((next) => load(next, seen));
    return seen.size;
  };
  const grown = book.nodes.flatMap((node) => {
    const to = spots.get(node.id);
    if (!to) return [];
    const reach = (id: string) => Math.abs((spots.get(id)?.[0] ?? 0) - to[0]);
    const under = book.edges.filter((e) => e.to === node.id && (spots.get(e.from)?.[1] ?? 0) > to[1]).map((e) => e.from).sort((a, b) => reach(a) - reach(b));
    const thick = 2.6 + 1.9 * Math.sqrt(load(node.id));
    return (under.length > 0 ? under : [null]).map((from, i) => ({ from, tip: node.id, thick: i === 0 ? thick : 2.8, line: from ? bend(spots.get(from) as Point, to) : bend([width / 2, height], to, STEM) }));
  });
  return finish(width, height, leaf, spots, grown);
}

/** Three or so boughs from one trunk, each carrying the ideas of its part in level pairs, so the crown is the same on both sides. */
function boughs(groups: string[][], width: number, leaf: number): Tree {
  const room = width / groups.length;
  const most = Math.max(...groups.map((g) => g.length));
  const rise = 118;
  const height = TRUNK + 62 + Math.ceil(most / 2) * rise + TALL;
  const spots = new Map<string, Point>();
  const grown = groups.flatMap((ids, g) => {
    const x = room * (g + 0.5);
    const outer = groups.length > 1 ? Math.abs(g - (groups.length - 1) / 2) / ((groups.length - 1) / 2) : 0;
    const foot = height - TRUNK - 66 + outer * 26;
    ids.forEach((id, i) => spots.set(id, [x + paired(i, ids.length) * (leaf / 2 + 17), foot - Math.floor(i / 2) * rise]));
    const line = bend([width / 2, height], [x, foot - Math.floor((ids.length - 1) / 2) * rise + 12], STEM);
    const main = { from: null, tip: ids[ids.length - 1], thick: 9, line, bough: ids };
    const twigs = ids.map((id, i) => {
      const to = spots.get(id) as Point;
      // A twig leaves the bough a little below the leaf it carries.
      return { from: null, tip: id, thick: 4 - i * 0.3, line: bend(nearest(line, to[1] + 44), [to[0], to[1] + 10]) };
    });
    return [main, ...twigs];
  });
  return finish(width, height, leaf, spots, grown);
}

/** Which side of its bough a leaf is on. The odd one out sits at the tip. */
const paired = (i: number, count: number) => (i === count - 1 && count % 2 ? 0 : i % 2 ? 1 : -1);

/** One stem with a leaf on either side, for a phone or a chapter with many parts. */
function climbing(ids: string[], width: number, leaf: number): Tree {
  const rise = 112;
  const rows = Math.ceil(ids.length / 2);
  const height = TRUNK + rows * rise + 20;
  const spots = new Map<string, Point>(ids.map((id, i) => [id, [width / 2 + paired(i, ids.length) * (leaf / 2 + 20), height - TRUNK - Math.floor(i / 2) * rise - TALL / 2 + 10]]));
  const stem = bend([width / 2, height], [width / 2, height - TRUNK - (rows - 1) * rise - TALL / 2 - 10], STEM);
  const grown = [
    { from: null, tip: ids[ids.length - 1], thick: 10, line: stem },
    ...ids.map((id) => {
      const to = spots.get(id) as Point;
      return { from: null, tip: id, thick: 4, line: bend(nearest(stem, to[1] + 40), [to[0], to[1] + 10]) };
    }),
  ];
  return finish(width, height, leaf, spots, grown);
}

interface Grown { from: string | null; tip: string; thick: number; line: ReturnType<typeof bend> }

function finish(width: number, height: number, leaf: number, spots: Map<string, Point>, grown: Grown[]): Tree {
  const taken = [...spots.values()];
  const clear = ([x, y]: Point) => x > 12 && x < width - 12 && y < height - 60 && taken.every(([lx, ly]) => Math.abs(x - lx) > leaf / 2 + 8 || Math.abs(y - ly) > TALL / 2 + 9);
  const sprigs = grown.flatMap(({ line }, b) =>
    [0.3, 0.44, 0.58, 0.72, 0.86].flatMap((t, i) => {
      const [x, y] = line.at(t);
      const side = (b + i) % 2 ? 1 : -1;
      return clear([x + side * 9, y - 6]) ? [{ x, y, turn: side * (48 + ((b * 7 + i * 13) % 24)), size: 0.8 + ((b * 5 + i * 3) % 5) * 0.09 }] : [];
    }),
  );
  return {
    width, height, leaf, sprigs,
    leaves: [...spots].map(([id, [x, y]]) => ({ id, x, y, tilt: Math.sign(Math.round(x - width / 2)) * 1.2 })),
    branches: grown.map(({ from, tip, thick, line }, i) => ({ key: `${from ?? "trunk"}-${tip}-${i}`, from, tip, shape: taper(line.d, line.stem ? Math.max(thick, 10) + 7 : thick, Math.max(2, thick * 0.5)) })),
  };
}

/** The idea and everything it rests on, down to the trunk. */
export function rootsOf(book: BookGraph, id: string): Set<string> {
  const found = new Set([id]);
  if (book.sourceType !== "sample") return found;
  for (const each of found) book.edges.filter((e) => e.to === each).forEach((e) => found.add(e.from));
  return found;
}
