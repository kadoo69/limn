import type { Place } from "./layout";
import { COVER, PAGE, RAISE } from "./layout";
import { n, type Cut } from "./tones";

export type Tree = "cypress" | "pine" | "palm" | "round";
export type Front = "merlons" | "plain" | "columns" | "rails" | "fence";

const range = (count: number) => Array.from({ length: count }, (_, i) => i);

/** One tree, standing at (x, foot). */
export function tree(kind: Tree, x: number, foot: number, h: number): Cut[] {
  const at = (dx: number, up: number) => `${n(x + dx * h)} ${n(foot - up * h)}`;
  if (kind === "cypress") return [["umber", `M${at(0, 0)}C${at(-0.2, 0.06)} ${at(-0.15, 0.66)} ${at(0, 1)}C${at(0.15, 0.66)} ${at(0.2, 0.06)} ${at(0, 0)}Z`], ["cast", `M${at(0, 0)}C${at(0.04, 0.3)} ${at(0.03, 0.7)} ${at(0, 1)}C${at(0.15, 0.66)} ${at(0.2, 0.06)} ${at(0, 0)}Z`]];
  if (kind === "pine") {
    const tiers = [[0.1, 0.27, 0.44], [0.32, 0.22, 0.4], [0.54, 0.16, 0.46]] as const;
    return [["dark", `M${at(-0.025, 0)}V${n(foot - h * 0.2)}H${n(x + h * 0.025)}V${n(foot)}Z`],
      ["umber", tiers.map(([up, half, tall]) => `M${at(-half, up)}L${at(0, up + tall)}L${at(half, up)}Q${at(0, up - 0.05)} ${at(-half, up)}Z`).join("")],
      ["cast", tiers.map(([up, half, tall]) => `M${at(0, up + tall)}L${at(half, up)}Q${at(half / 2, up - 0.02)} ${at(0, up - 0.025)}Z`).join("")]];
  }
  if (kind === "palm") {
    const leaves = [[-0.34, 0.86], [-0.27, 1.05], [0.27, 1.05], [0.34, 0.86], [-0.2, 0.7], [0.2, 0.7]] as const;
    return [["umber", `M${at(-0.03, 0)}C${at(-0.01, 0.4)} ${at(-0.03, 0.6)} ${at(-0.012, 0.92)}H${n(x + h * 0.012)}C${at(0.02, 0.6)} ${at(0.02, 0.4)} ${at(0.03, 0)}Z`], ["rust", leaves.map(([dx, up]) => `M${at(0, 0.9)}Q${at(dx * 0.6, up + 0.12)} ${at(dx, up - 0.06)}Q${at(dx * 0.5, up - 0.01)} ${at(0, 0.9)}Z`).join("")]];
  }
  return [["umber", `M${at(-0.035, 0)}L${at(-0.02, 0.5)}H${n(x + h * 0.02)}L${at(0.035, 0)}Z`], ["rust", `M${at(-0.27, 0.62)}C${at(-0.36, 0.38)} ${at(-0.1, 0.28)} ${at(0, 0.36)}C${at(0.12, 0.26)} ${at(0.38, 0.4)} ${at(0.27, 0.64)}C${at(0.3, 0.9)} ${at(0.1, 1)} ${at(0, 0.98)}C${at(-0.12, 1)} ${at(-0.3, 0.88)} ${at(-0.27, 0.62)}Z`],
    ["cast", `M${at(0, 0.36)}C${at(0.12, 0.26)} ${at(0.38, 0.4)} ${at(0.27, 0.64)}C${at(0.3, 0.9)} ${at(0.1, 1)} ${at(0, 0.98)}C${at(0.12, 0.8)} ${at(0.14, 0.56)} ${at(0, 0.36)}Z`]];
}

/** Where the wall round the place stands, and how tall it and its gate are. */
const LINE = 46;
const TALL = 44;
export const GATE = { half: 58, tall: 84, way: 25 };

/** The wall in front, with an opening left for the gate. It is the same on both sides of the middle. */
export function front(kind: Front, { w, wall: [from, to], ground }: Place): Cut[] {
  const [foot, top] = [ground + LINE, ground + LINE - TALL];
  const span = w / 2 - GATE.half - from;
  /** The same row on each side, counted from the gate outward. */
  const row = (step: number, draw: (x: number) => string) => {
    const count = Math.max(2, Math.round(span / step));
    return range(count + 1).flatMap((i) => [w / 2 - GATE.half - (span * i) / count, w / 2 + GATE.half + (span * i) / count]).map(draw).join("");
  };
  const strip = (y: number, h: number, out = 0) => `M${n(from - out)} ${n(y)}H${n(to + out)}V${n(y + h)}H${n(from - out)}Z`;
  if (kind === "merlons") return [["straw", strip(top, TALL)], ["straw", row(29, (x) => `M${n(x - 8)} ${n(top + 1)}V${n(top - 13)}h16V${n(top + 1)}Z`)], ["fold", strip(top + 7, 4) + strip(foot - 9, 9)]];
  if (kind === "columns") return [["fold", strip(top, TALL)], ["cream", row(26, (x) => `M${n(x - 5)} ${n(foot - 6)}V${n(top + 6)}h10V${n(foot - 6)}Z`)], ["sand", strip(top - 4, 11, 6) + strip(foot - 8, 8, 6)]];
  if (kind === "rails") return [["umber", row(11, (x) => `M${n(x - 1.500)} ${n(foot)}V${n(top + 3)}L${n(x)} ${n(top - 4)}L${n(x + 1.500)} ${n(top + 3)}V${n(foot)}Z`)], ["umber", strip(top + 9, 3) + strip(foot - 10, 3)], ["straw", strip(foot - 6, 6, 4)]];
  if (kind === "fence") return [["rust", strip(top + 12, 6) + strip(top + 27, 6)], ["umber", row(46, (x) => `M${n(x - 4)} ${n(foot)}V${n(top + 3)}h8V${n(foot)}Z`)]];
  return [["straw", strip(top, TALL)], ["clay", strip(top - 5, 8, 5)], ["fold", strip(foot - 9, 9)]];
}

/** The gate, always in the middle. */
export function gate({ w, ground }: Place): Cut[] {
  const [x, foot] = [w / 2, ground + LINE];
  const top = foot - GATE.tall;
  const [l, r, way] = [x - GATE.half, x + GATE.half, GATE.way];
  return [
    ["dark", `M${n(x - way - 3)} ${n(foot)}V${n(foot - 58)}H${n(x + way + 3)}V${n(foot)}Z`],
    ["sand", `M${n(l)} ${n(foot)}V${n(top + 14)}H${n(r)}V${n(foot)}H${n(x + way)}V${n(foot - 34)}A${way} ${way} 0 0 0 ${n(x - way)} ${n(foot - 34)}V${n(foot)}Z`],
    ["fold", `M${n(x + way + 12)} ${n(foot)}V${n(top + 14)}H${n(r)}V${n(foot)}Z`],
    ["clay", `M${n(l - 5)} ${n(top + 6)}H${n(r + 5)}V${n(top + 16)}H${n(l - 5)}ZM${n(l + 14)} ${n(top + 6)}L${n(x)} ${n(top - 14)}L${n(r - 14)} ${n(top + 6)}Z`],
  ];
}

/** A ribbon from the book comes out of the gate. It is the way in, and the one red thing. */
export const ribbon = ({ w, ground }: Place) => `M${n(w / 2 - 11)} ${n(ground + LINE)}H${n(w / 2 + 11)}L${n(w / 2 + 16)} ${n(ground + PAGE + 26)}L${n(w / 2)} ${n(ground + PAGE + 14)}L${n(w / 2 - 16)} ${n(ground + PAGE + 26)}Z`;

export const terrace = ([from, to]: [number, number], ground: number): Cut[] => {
  const top = ground - RAISE;
  return [["cast", `M${n(from - 5)} ${n(ground + 20)}V${n(top + 6)}H${n(from)}V${n(ground + 20)}Z`], ["sand", `M${n(from)} ${n(ground + 20)}V${n(top)}H${n(to)}V${n(ground + 20)}Z`], ["clay", `M${n(from - 5)} ${n(top - 5)}H${n(to + 5)}V${n(top + 4)}H${n(from - 5)}Z`], ["fold", `M${n(to - 26)} ${n(ground + 20)}V${n(top + 4)}H${n(to)}V${n(ground + 20)}Z`]];
};

/** The open book everything stands up from, seen a little from above. */
export function openBook({ w, ground }: Place) {
  const [back, near, c] = [ground - 22, ground + PAGE, w / 2];
  const leaf = (side: 1 | -1) => `M${n(c)} ${n(back + 10)}C${n(c + side * 60)} ${n(back - 5)} ${n(c + side * 180)} ${n(back - 3)} ${n(c + side * (c - 62))} ${n(back)}L${n(c + side * (c - 14))} ${n(near)}C${n(c + side * 220)} ${n(near - 7)} ${n(c + side * 70)} ${n(near - 9)} ${n(c)} ${n(near + 10)}Z`;
  const edge = (side: 1 | -1) => `M${n(c + side * (c - 14))} ${n(near)}C${n(c + side * 220)} ${n(near - 7)} ${n(c + side * 70)} ${n(near - 9)} ${n(c)} ${n(near + 10)}V${n(near + 26)}C${n(c + side * 70)} ${n(near + 9)} ${n(c + side * 220)} ${n(near + 11)} ${n(c + side * (c - 14))} ${n(near + 18)}Z`;
  /** Lines of print, too small to read. They follow the page. */
  const print = range(4).flatMap((i) => [1, -1].map((side) => {
    const y = near - 8 - i * 11;
    return `M${n(c + side * 96)} ${n(y - 5)}C${n(c + side * 200)} ${n(y - 7)} ${n(c + side * 300)} ${n(y - 3)} ${n(c + side * (c - 60 - i * 5))} ${n(y)}`;
  })).join("");
  return {
    cover: `M6 ${n(near + 12)}L54 ${n(back - 6)}H${n(w - 54)}L${n(w - 6)} ${n(near + 12)}V${n(near + COVER - 8)}Q${n(w - 6)} ${n(near + COVER)} ${n(w - 16)} ${n(near + COVER)}H16Q6 ${n(near + COVER)} 6 ${n(near + COVER - 8)}Z`,
    pages: leaf(-1) + leaf(1), edges: edge(-1) + edge(1), print,
    layers: range(3).flatMap((i) => [1, -1].map((side) => `M${n(c + side * (c - 14))} ${n(near + 5 + i * 4.500)}C${n(c + side * 220)} ${n(near - 2 + i * 4.500)} ${n(c + side * 70)} ${n(near - 4 + i * 4.500)} ${n(c)} ${n(near + 15 + i * 4)}`)).join(""),
  };
}

/** The pond laid on the page in front, with the light on it. */
export const pond = ({ w, ground }: Place): Cut[] => {
  const y = ground + 68;
  return [["straw", `M150 ${y}C260 ${y - 24} ${w - 260} ${y - 24} ${w - 150} ${y}C${w - 190} ${y + 20} 190 ${y + 20} 150 ${y}Z`], ["cream", `M230 ${y - 4}H330V${y - 1.500}H230ZM${w - 330} ${y - 4}H${w - 230}V${y - 1.500}H${w - 330}ZM280 ${y + 5}H350V${y + 7}H280ZM${w - 350} ${y + 5}H${w - 280}V${y + 7}H${w - 350}Z`]];
};
