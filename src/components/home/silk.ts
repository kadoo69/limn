/** The ribbon of Home as geometry: a line through a few places on the page, and the cloth that lies along it. Pure numbers, worked out once for each layout. */
export type Spot = readonly [x: number, y: number];
export interface Shade { y: number; colour: string }
export interface Silk { left: number; top: number; width: number; height: number; line: Spot[]; cloth: string; sheen: string; hems: string[]; shades: Shade[] }

const STEP = 12;
const smooth = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const fixed = (v: number) => Math.round(v * 10) / 10;

/** The line at every step on the way down. It leaves each place in the direction of the next one, so it has no corners. */
export function lineThrough(spots: Spot[]): Spot[] {
  const slope = spots.map((_, i) => {
    const [a, b] = [spots[Math.max(0, i - 1)], spots[Math.min(spots.length - 1, i + 1)]];
    // The ends hang straight.
    return i === 0 || i === spots.length - 1 ? 0 : (b[0] - a[0]) / (b[1] - a[1]);
  });
  const line: Spot[] = [];
  for (let i = 0; i < spots.length - 1; i++) {
    const [[x0, y0], [x1, y1]] = [spots[i], spots[i + 1]];
    const high = y1 - y0;
    const n = Math.max(1, Math.round(high / STEP));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const [t2, t3] = [t * t, t * t * t];
      line.push([(2 * t3 - 3 * t2 + 1) * x0 + (t3 - 2 * t2 + t) * high * slope[i] + (3 * t2 - 2 * t3) * x1 + (t3 - t2) * high * slope[i + 1], y0 + high * t]);
    }
  }
  return [...line, spots[spots.length - 1]];
}

export interface Cloth { wide: number; /** Where the carpet bends over the edge of the book, and where it hangs free. */ bend: number; free: number; /** Where it turns over once. */ twist: number; /** Where the evening ends and the night has come. */ dusk: number; night: number }

/** The cloth along the line. Its light changes with the way it leans, so a flat drawing looks like silk. */
export function silkAlong(spots: Spot[], { wide, bend, free, twist, dusk, night }: Cloth): Silk {
  const line = lineThrough(spots);
  const [sides, sheen, hems]: [Spot[][], Spot[][], Spot[][]] = [[[], []], [[], []], [[], []]];
  const shades: Shade[] = [];
  line.forEach(([x, y], i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny] = [(b[1] - a[1]) / long, -(b[0] - a[0]) / long];
    const lean = (b[0] - a[0]) / long;
    const turned = Math.PI * smooth((y - twist) / 130 + 0.5);
    const open = Math.cos(turned) * (1 - 0.16 * Math.abs(lean));
    const at = (share: number): Spot => [fixed(x + nx * share * wide * 0.5 * open), fixed(y + ny * share * wide * 0.5 * open)];
    sides[0].push(at(-1)); sides[1].push(at(1));
    sheen[0].push(at(-0.5)); sheen[1].push(at(0.05));
    hems[0].push(at(-0.8)); hems[1].push(at(0.8));
    // Lit from the upper left like everything else. The far side is a little deeper, and at a turn the edge is dark.
    const light = 0.5 + 0.42 * lean - 0.5 * (1 - Math.abs(Math.cos(turned))) - (turned > Math.PI / 2 ? 0.16 : 0);
    const day = mix([150, 44, 26], [206, 76, 48], Math.min(1, Math.max(0, light)));
    const dark = mix([104, 28, 17], [158, 50, 30], Math.min(1, Math.max(0, light + 0.12)));
    let colour = mix(day, dark, smooth((y - dusk) / (night - dusk)));
    if (y < bend) colour = [166, 50, 28];
    else if (y < free) colour = [112, 33, 18];
    else colour = mix([112, 33, 18], colour, smooth((y - free) / 54));
    shades.push({ y: fixed(y), colour: `rgb(${colour.join(" ")})` });
    if (i > 0 && i < line.length - 1 && line[i - 1][1] < bend && y >= bend) shades.splice(-1, 0, { y: bend, colour: "rgb(166 50 28)" }, { y: bend + 0.5, colour: "rgb(112 33 18)" });
  });
  const round = ([one, other]: Spot[][]) => `M${one.map((p) => p.join(" ")).join("L")}L${other.toReversed().map((p) => p.join(" ")).join("L")}Z`;
  const xs = line.map(([x]) => x);
  const left = Math.floor(Math.min(...xs) - wide - 12);
  const top = line[0][1];
  return {
    left, top, width: Math.ceil(Math.max(...xs) + wide + 12) - left, height: line[line.length - 1][1] - top, line,
    cloth: round(sides), sheen: round(sheen), hems: hems.map((one) => `M${one.map((p) => p.join(" ")).join("L")}`), shades: shades.sort((a, b) => a.y - b.y),
  };
}

/** Where the cut end is on its way. It hangs over the edge a little at first, then stays at the same height of the window until all of it is out. at: how far the page has been scrolled, from 0 to 1. */
export function wayOf(line: Spot[], { hang, window: high, scroll, share }: { hang: number; window: number; scroll: number; share: number }): { at: number; x: number; y: number; turn: number }[] {
  /** How far the cloth leans here, in degrees, so that its end is cut straight across. */
  const turnAt = (y: number) => {
    const i = Math.max(1, Math.min(line.length - 2, line.findIndex((spot) => spot[1] >= y)));
    return (-Math.atan2(line[i + 1][0] - line[i - 1][0], line[i + 1][1] - line[i - 1][1]) * 180) / Math.PI;
  };
  const start = line[0][1] + hang;
  const end = line[line.length - 1];
  const reach = (y: number) => (y - share * high) / scroll;
  const out = line.filter(([, y], i) => y > start && i % 3 === 0 && reach(y) > 0 && reach(y) < 1).map(([x, y]) => ({ at: reach(y), x, y }));
  const y0 = Math.max(start, share * high);
  const first = line.findLast(([, y]) => y <= y0) ?? line[0];
  const all = [{ at: 0, x: first[0], y: Math.min(y0, end[1]) }];
  if (reach(start) > 0) all.push({ at: reach(start), x: line.findLast(([, y]) => y <= start)![0], y: start });
  all.push(...out);
  if (reach(end[1]) > 0 && reach(end[1]) < 1) all.push({ at: reach(end[1]), x: end[0], y: end[1] });
  const last = all[all.length - 1];
  return [...all, { ...last, at: 1 }].map((step) => ({ ...step, turn: Math.round(turnAt(step.y) * 10) / 10 }));
}