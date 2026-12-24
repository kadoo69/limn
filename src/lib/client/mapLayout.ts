import { graphlib, layout } from "@dagrejs/dagre";
import type { BookGraph, ConceptEdge } from "@/lib/types";

export interface Cell { id: string; x: number; y: number; w: number; h: number }
/** `implied` links are already told by a longer route, so the map draws them only on request. */
export interface PlacedEdge { from: string; to: string; relation: string; path: string; ribbon: string; implied: boolean }
export interface PlacedMap { cells: Cell[]; edges: PlacedEdge[]; height: number; card: number }

interface Gap { x: number; room: number; side: -1 | 0 | 1 }
/** The gap an edge takes through each row between its two ends. */
type Route = number[];

const MIN_CARD = 138;
const MAX_CARD = 196;
const LANE = 10;

export function gapFor(width: number): number {
  return width < 480 ? 12 : 16;
}

export function columnsFor(width: number): number {
  const gap = gapFor(width);
  return Math.max(1, Math.min(5, Math.floor((width + gap) / (MIN_CARD + gap))));
}

function cardWidth(width: number, columns: number): number {
  return Math.min(MAX_CARD, Math.floor((width - gapFor(width) * (columns - 1)) / columns));
}

function restingEdges(book: BookGraph): Set<ConceptEdge> {
  const next = new Map<string, string[]>();
  for (const e of book.edges) next.set(e.from, [...(next.get(e.from) ?? []), e.to]);
  const reaches = (from: string, to: string, seen = new Set<string>()): boolean => {
    if (from === to) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return (next.get(from) ?? []).some((id) => reaches(id, to, seen));
  };
  return new Set(book.edges.filter((e) => !(next.get(e.from) ?? []).some((id) => id !== e.to && reaches(id, e.to))));
}

/**
 * Dagre decides the ranks. A rank wider than the column is split into rows, so the map never has
 * to shrink its text to fit, and each row is then ordered to keep its lines short and apart.
 */
export function arrangeRows(book: BookGraph, columns: number): string[][] {
  const resting = [...restingEdges(book)];
  const graph = new graphlib.Graph();
  graph.setGraph({ rankdir: "TB", nodesep: 20, ranksep: 40 });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const node of book.nodes) graph.setNode(node.id, { width: 170, height: 60 });
  for (const edge of resting) graph.setEdge(edge.from, edge.to);
  layout(graph);

  const ranks = new Map<number, { id: string; x: number }[]>();
  for (const node of book.nodes) {
    const { x, y } = graph.node(node.id) as { x: number; y: number };
    const key = Math.round(y);
    ranks.set(key, [...(ranks.get(key) ?? []), { id: node.id, x }]);
  }
  const leads = new Set(resting.map((e) => e.from));
  const rows: string[][] = [];
  for (const [, rank] of [...ranks].sort((a, b) => a[0] - b[0])) {
    // Ideas that lead further down go in the lower row, so fewer lines have to pass between cards.
    const ids = rank.sort((a, b) => Number(leads.has(a.id)) - Number(leads.has(b.id)) || a.x - b.x).map((n) => n.id);
    const rowCount = Math.ceil(ids.length / columns);
    let start = 0;
    for (let row = 0; row < rowCount; row++) {
      const size = Math.ceil((ids.length - start) / (rowCount - row));
      rows.push(ids.slice(start, start + size));
      start += size;
    }
  }
  return untangle(rows, resting, columns);
}

function untangle(rows: string[][], edges: ConceptEdge[], columns: number): string[][] {
  const width = columns * 160 - 16;
  const cost = (order: string[][]) => tangle(order, edges, order.map((row) => rowSlots(row.length, 144, 16, width, [])));
  let best = rows.map((row) => [...row]);
  let bestCost = cost(best);
  for (let sweep = 0; sweep < 3; sweep++) {
    const before = bestCost;
    for (let r = 0; r < best.length; r++) {
      for (const row of orders(best[r])) {
        const next = best.map((old, i) => (i === r ? row : old));
        const nextCost = cost(next);
        if (nextCost < bestCost - 0.01) [best, bestCost] = [next, nextCost];
      }
    }
    if (bestCost === before) break;
  }
  return best;
}

function orders(row: string[]): string[][] {
  if (row.length < 2) return [row];
  return row.flatMap((id, i) => orders([...row.slice(0, i), ...row.slice(i + 1)]).map((rest) => [id, ...rest]));
}

/** How far the lines travel sideways, plus a charge for every pair that crosses. */
function tangle(rows: string[][], edges: ConceptEdge[], slots: number[][]): number {
  const at = new Map(rows.flatMap((row, r) => row.map((id, i) => [id, { r, x: slots[r][i] + 72 }] as const)));
  const gaps = slots.map((xs) => gapsOf(xs, 144));
  const bands: [number, number, string, string][][] = rows.map(() => []);
  let total = 0;
  for (const edge of edges) {
    const from = at.get(edge.from);
    const to = at.get(edge.to);
    if (!from || !to) continue;
    const route = chooseRoute(from, to, gaps);
    const xs = [from.x, ...route.map((g, i) => gaps[from.r + 1 + i][g].x), to.x];
    for (let i = 1; i < xs.length; i++) {
      total += Math.abs(xs[i] - xs[i - 1]);
      bands[from.r + i - 1].push([xs[i - 1], xs[i], edge.from, edge.to]);
    }
  }
  for (const band of bands) {
    band.forEach((a, i) => {
      for (const b of band.slice(i + 1)) {
        if (a[2] !== b[2] && a[3] !== b[3] && (a[0] - b[0]) * (a[1] - b[1]) < 0) total += 120;
      }
    });
  }
  return total;
}

/** Left edges of a centred row. Loose rows breathe a little, and busy gaps get more room. */
function rowSlots(count: number, w: number, gap: number, width: number, needs: number[]): number[] {
  const wanted = Array.from({ length: count - 1 }, (_, i) => Math.max(gap, needs[i] ?? 0));
  const spare = width - count * w - wanted.reduce((sum, g) => sum + g, 0);
  const extra = Math.max(0, Math.min(34, spare / (count + 1)));
  // Without enough room for every wanted gap, they all give way together.
  const shrink = spare < 0 ? (width - count * w) / (width - count * w - spare) : 1;
  const gaps = wanted.map((g) => g * shrink + extra);
  let x = (width - count * w - gaps.reduce((sum, g) => sum + g, 0)) / 2;
  return Array.from({ length: count }, (_, i) => {
    const left = x;
    x += w + (gaps[i] ?? 0);
    return left;
  });
}

/** Everywhere a line may pass a row: outside its first card, between cards, outside its last. */
function gapsOf(xs: number[], w: number): Gap[] {
  const between = xs.slice(1).map((x, i): Gap => ({ x: (xs[i] + w + x) / 2, room: x - xs[i] - w, side: 0 }));
  return [{ x: xs[0] - LANE, room: 0, side: -1 }, ...between, { x: xs[xs.length - 1] + w + LANE, room: 0, side: 1 }];
}

/** The way down through the gaps with the least sideways travel. */
function chooseRoute(from: { r: number; x: number }, to: { r: number; x: number }, gaps: Gap[][]): Route {
  let paths: { x: number; cost: number; route: Route }[] = [{ x: from.x, cost: 0, route: [] }];
  for (let r = from.r + 1; r < to.r; r++) {
    paths = gaps[r].map((gap, g) => {
      const best = paths.reduce((a, b) => (a.cost + Math.abs(a.x - gap.x) <= b.cost + Math.abs(b.x - gap.x) ? a : b));
      return { x: gap.x, cost: best.cost + Math.abs(best.x - gap.x), route: [...best.route, g] };
    });
  }
  return paths.reduce((a, b) => (a.cost + Math.abs(a.x - to.x) <= b.cost + Math.abs(b.x - to.x) ? a : b)).route;
}

/** Some lines pass outside the first or last card. The cards then step in just enough to keep them on the canvas. */
export function placeMap(book: BookGraph, rows: string[][], width: number, heights: Record<string, number>): PlacedMap {
  const { placed, left, right } = place(book, rows, width, heights, 0);
  const spill = Math.ceil(Math.max(2 - left, right - width + 2));
  return spill > 0 && width > 0 ? place(book, rows, width, heights, Math.min(24, spill)).placed : placed;
}

function place(book: BookGraph, rows: string[][], full: number, heights: Record<string, number>, inset: number) {
  const width = full - inset * 2;
  const w = cardWidth(width, columnsFor(full));
  const gap = gapFor(width);
  const rowGap = width < 480 ? 34 : 40;
  const resting = restingEdges(book);
  const rowOf = new Map(rows.flatMap((row, r) => row.map((id, i) => [id, { r, i }] as const)));
  const links = book.edges.flatMap((edge) => {
    const from = rowOf.get(edge.from);
    const to = rowOf.get(edge.to);
    return from && to && from.r < to.r ? [{ edge, from, to, implied: !resting.has(edge) }] : [];
  });
  type Link = (typeof links)[number];

  const routesFor = (slots: number[][], gaps: Gap[][]) =>
    new Map(links.map((l) => [l, chooseRoute({ r: l.from.r, x: slots[l.from.r][l.from.i] + w / 2 }, { r: l.to.r, x: slots[l.to.r][l.to.i] + w / 2 }, gaps)]));
  /** Lines from one idea share a lane, so a gap needs room for its ideas and not for every line. */
  const lanes = (routes: Map<Link, Route>, r: number, g: number, only: (l: Link) => boolean) =>
    [...new Set(links.filter((l) => only(l) && l.from.r < r && l.to.r > r && routes.get(l)?.[r - l.from.r - 1] === g).map((l) => l.edge.from))];

  let slots = rows.map((row) => rowSlots(row.length, w, gap, width, []));
  const first = routesFor(slots, slots.map((xs) => gapsOf(xs, w)));
  slots = rows.map((row, r) =>
    rowSlots(row.length, w, gap, width, row.slice(1).map((_, i) => 18 + LANE * (lanes(first, r, i + 1, (l) => !l.implied).length - 1))),
  );
  const gaps = slots.map((xs) => gapsOf(xs, w));
  const routes = routesFor(slots, gaps);

  const cells: Cell[] = [];
  const bands: { top: number; bottom: number }[] = [];
  let y = 0;
  rows.forEach((row, r) => {
    const tallest = Math.max(...row.map((id) => heights[id] ?? 60));
    row.forEach((id, i) => {
      const h = heights[id] ?? 60;
      cells.push({ id, x: inset + slots[r][i], y: y + (tallest - h) / 2, w, h });
    });
    bands.push({ top: y, bottom: y + tallest });
    y += tallest + rowGap;
  });
  const at = new Map(cells.map((c) => [c.id, c]));
  const centre = (id: string) => (at.get(id)?.x ?? 0) + w / 2;

  const laneX = (link: Link, r: number): number => {
    const g = routes.get(link)?.[r - link.from.r - 1] ?? 0;
    const here = gaps[r][g];
    const sharing = lanes(routes, r, g, (l) => !l.implied || l.implied === link.implied).sort((a, b) => centre(a) - centre(b));
    const place = sharing.indexOf(link.edge.from);
    if (here.side !== 0) return inset + here.x + here.side * 5 * (here.side < 0 ? sharing.length - 1 - place : place);
    const step = sharing.length > 1 ? Math.min(LANE, (here.room - 8) / (sharing.length - 1)) : 0;
    return inset + here.x + (place - (sharing.length - 1) / 2) * step;
  };
  const ways = new Map(links.map((l) => [l, Array.from({ length: l.to.r - l.from.r - 1 }, (_, i) => laneX(l, l.from.r + 1 + i))]));

  /** Lines meet a card at spread-out points, in the order they arrive, so they stay apart. */
  const anchor = (link: Link, end: "from" | "to"): number => {
    const id = link.edge[end];
    const heading = (l: Link) => {
      const way = ways.get(l) ?? [];
      return (end === "from" ? way[0] : way[way.length - 1]) ?? centre(l.edge[end === "from" ? "to" : "from"]);
    };
    const peers = links.filter((l) => l.edge[end] === id && (!l.implied || link.implied)).sort((a, b) => heading(a) - heading(b));
    const spread = Math.min(w * 0.6, (peers.length - 1) * 20);
    return centre(id) + (peers.length > 1 ? (peers.indexOf(link) / (peers.length - 1) - 0.5) * spread : 0);
  };

  const n = (v: number) => v.toFixed(1);
  const edges = links.map((link): PlacedEdge => {
    const { edge, from, to } = link;
    const start = at.get(edge.from) as Cell;
    const end = at.get(edge.to) as Cell;
    const stops = [anchor(link, "from"), ...(ways.get(link) ?? []), anchor(link, "to")];
    let path = `M${n(stops[0])} ${n(start.y + start.h)}`;
    // Lines turn only in the open space between rows, and pass a row of cards straight down.
    for (let r = from.r; r < to.r; r++) {
      const x1 = stops[r - from.r];
      const x2 = stops[r - from.r + 1];
      const y1 = bands[r].bottom;
      const y2 = bands[r + 1].top - (r + 1 === to.r ? 5 : 0);
      const middle = (y1 + y2) / 2;
      path += ` L${n(x1)} ${n(y1)} C${n(x1)} ${n(middle)} ${n(x2)} ${n(middle)} ${n(x2)} ${n(y2)}`;
    }
    path += ` L${n(stops[stops.length - 1])} ${n(end.y - 5)}`;
    return { from: edge.from, to: edge.to, relation: edge.relation, path, ribbon: taper(path), implied: link.implied };
  });
  const lanesX = [...ways.values()].flat();
  return {
    placed: { cells, edges, height: Math.max(0, y - rowGap), card: w },
    left: Math.min(0, ...lanesX),
    right: Math.max(full, ...lanesX),
  };
}

/** Turns a centre line into a filled stroke that is fullest where it leaves an idea and fine where it lands. */
export function taper(path: string, wide = 1.9, fine = 0.7): string {
  const points: [number, number][] = [];
  let [cx, cy] = [0, 0];
  for (const part of path.match(/[MLC][^MLC]*/g) ?? []) {
    const v = part.slice(1).trim().split(/[\s,]+/).map(Number);
    if (part[0] === "C") {
      for (let i = 1; i <= 30; i++) {
        const t = i / 30;
        const u = 1 - t;
        const at = (k: number, from: number) => u * u * u * from + 3 * u * u * t * v[k] + 3 * u * t * t * v[k + 2] + t * t * t * v[k + 4];
        points.push([at(0, cx), at(1, cy)]);
      }
      [cx, cy] = [v[4], v[5]];
    } else if (part[0] === "M" || Math.hypot(v[0] - cx, v[1] - cy) > 0.5) {
      points.push([v[0], v[1]]);
      [cx, cy] = [v[0], v[1]];
    }
  }
  const left: string[] = [];
  const right: string[] = [];
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)];
    const [bx, by] = points[Math.min(points.length - 1, i + 1)];
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const half = (wide + (fine - wide) * (i / Math.max(1, points.length - 1))) / 2;
    const [nx, ny] = [(-(by - ay) / length) * half, ((bx - ax) / length) * half];
    left.push(`${(x + nx).toFixed(2)} ${(y + ny).toFixed(2)}`);
    right.unshift(`${(x - nx).toFixed(2)} ${(y - ny).toFixed(2)}`);
  });
  return `M${left.join("L")}L${right.join("L")}Z`;
}
