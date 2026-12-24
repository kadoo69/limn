import { arch, box, dome, leaf, move, pen, place, ring, times, turn, type Piece, type Point } from "../cut";
import { cloud, crescent, dice, sprig, sun } from "./shared";
import { TONGS, WATER_CARRIER } from "./idgahPeople";

export const dawnSky = (): Piece[] => [...sun(16, 34, 19), cloud(-46, 46, 62, "sheet"), cloud(60, 60, 48, "sheet"), cloud(-78, 66, 34, ["sheet", "haze", 0.5])];

/** The town far off, with the mosque they will walk to. */
export const farTown = (): Piece[] => [
  { cut: [dome(16, 20, 21, 27), dome(-1, 18, 10, 14), dome(33, 18, 10, 14)], tint: ["l2", "l3", 0.3] },
  { cut: [crescent(16, 49, 2), pen("-14,0/ -9,0/ -9.4,34/ -8.6,35/ -8.6,37/ -10,37/ -11.5,43/ -13,37/ -14.4,37/ -14.4,35/ -13.6,34/"), pen("41,0/ 46,0/ 45.6,34/ 46.4,35/ 46.4,37/ 45,37/ 43.5,43/ 42,37/ 40.6,37/ 40.6,35/ 41.4,34/")], tint: ["l2", "l3", 0.3] },
  { cut: [pen("-10,0/ 42,0/ 42,20/ -10,20/")], holes: [arch(16, 0, 9, 16), arch(3, 0, 5.4, 12), arch(29, 0, 5.4, 12), arch(-4.6, 0, 4, 9), arch(36.6, 0, 4, 9)], tint: ["l2", "l3", 0.18], over: 1 },
  { cut: [pen("-100,0/ 100,0/ 100,13/ 84,17 66,12 48,15 30,8 8,9.6 -14,7 -34,12 -56,9 -78,15 -100,11/")], tint: ["l2", "l3", 0.42], over: 2 },
];

const thatch = pen("-99,37/ -92,45 -81,58 -70,65/ -40,65.6/ -28,57 -16,45 -9,35.6/ -12.6,36.6/ -14,33.4/ -17.6,36.4/ -20,33/ -24,36.4/ -27,33/ -31,36.6/ -35,33.4/ -39,36.8/ -43,33.6/ -47,37/ -51,33.6/ -55,37/ -59,33.8/ -63,37.2/ -67,34/ -71,37.4/ -75,34/ -79,37.6/ -83,34.4/ -87,37.6/ -91,34.4/ -95,38/");
/** Ameena's mud house, and the light in its door. */
export const house = (): Piece[] => [
  { cut: [box(-66, 1, -44, 34)], tint: "glow", over: -1, lit: true },
  { cut: [pen("-92,0/ -16,0/ -17.4,38/ -91,38/")], holes: [arch(-55, 0.4, 17, 31), arch(-82, 14, 7, 11), arch(-28, 14, 7, 11)], tint: "l2" },
  // Lines pressed into the mud by hand, the way such walls are finished.
  { cut: [pen("-91.8,8.6/ -64.6,8.6/ -64.6,10/ -91.7,10/"), pen("-45.4,8.6/ -16.4,8.6/ -16.5,10/ -45.4,10/"), ...times(7, (i) => leaf(-89.6 + i * 3.6, 4.4, 3, 2, 90)), ...times(7, (i) => leaf(-42.6 + i * 3.8, 4.4, 3, 2, 90))], tint: "sheet", over: 1 },
  { cut: [pen("-66.4,0/ -63.6,0/ -63.6,18.4/ -62.4,24 -58.8,28.8 -55,32.6/ -51.2,28.8 -47.6,24 -46.4,18.4/ -46.4,0/ -43.6,0/ -43.6,19/ -45,26 -49.6,32 -55,36.6/ -60.4,32 -65,26 -66.4,19/")], tint: "l3", over: 1 },
  { cut: [thatch], holes: [...times(11, (i) => leaf(-85 + i * 6, 41.4, 5, 1, 80 + i * 2)), ...times(8, (i) => leaf(-76 + i * 6, 49.6, 5, 1, 78 + i * 3)), ...times(5, (i) => leaf(-68 + i * 6.4, 57.4, 4, 0.9, 80 + i * 5))], tint: "l3", over: 2 },
  { cut: [pen("-71.6,63/ -69.4,68.4 -40.6,69 -38,63.4/ -55,61.4")], tint: ["l3", "l4", 0.4], over: 3 },
];

/** The neem tree over the yard. */
export function neem(): Piece[] {
  const roll = dice(11);
  const crown = (n: number, spread: number) => times(n, (i) => {
    const a = (i / n) * Math.PI * 2 + roll() * 0.4;
    const r = spread * (0.35 + roll() * 0.65);
    return sprig(66 + Math.cos(a) * 25 * r, 62 + Math.sin(a) * 15 * r, 12 + roll() * 6, -62 + Math.cos(a) * 70 + (Math.sin(a) > 0 ? 60 : 0) + roll() * 24, 5, 2.6);
  }).flat();
  return [
    { cut: crown(16, 1), tint: ["l3", "l2", 0.2], over: -1 },
    { cut: [pen("58,0/ 74,0/ 70.6,4 69.4,16 70.4,30 75,40 84,49 94,55/ 83.4,52 74.4,45.4 72.4,56 75.4,68/ 70,58 67.4,45 62.4,54 52,62 42,65/ 52,57 60.6,47 63.4,34 63.6,18 62.4,5")], holes: [pen("66,14/ 67,20 66.6,27/ 65.6,20"), pen("67.6,7/ 68.2,11 67.8,16/ 67,11")], tint: "l4" },
    { cut: crown(15, 0.92), tint: "l3", over: 1 },
    { cut: crown(9, 0.7), tint: ["l3", "l4", 0.55], over: 2 },
  ];
}

const pot = (x: number, y: number, by: number): Piece[] => place([
  { cut: [pen("-4.6,0/ 4.6,0/ 9.4,5 9.8,10 6,14.6 3.6,16/ 5.4,18.6/ -5.4,18.6/ -3.6,16/ -6,14.6 -9.8,10 -9.4,5")], tint: ["l3", "l4", 0.55] },
  { cut: [pen("-9.7,8/ 0,7 9.7,8/ 9.8,10/ 0,9 -9.8,10/"), ...times(6, (i) => leaf(-7.4 + i * 3, 10.6 - Math.sin((i / 5) * Math.PI) * 0.8, 2.4, 1.4, 90))], tint: "l1", over: 1 },
], x, y, by);
const hen = (x: number, y: number, by: number, flip = false): Piece[] => place([
  { cut: [pen("-2,0/ 1.6,0/ 0,0.8 0.2,4/ -0.6,4/ -0.6,0.8"), pen("2.2,0/ 5.8,0/ 4.2,0.8 4.2,4/ 3.4,4/ 3.4,0.8")], tint: "light" },
  { cut: [pen("-9.6,14.6/ -10.6,9.4 -6,4.4 1,3 7,5 9.4,9.6 9.8,15.6 12.6,17.4/ 9.6,18.6 8,20 5.4,18.4 4,13.4 0,11.4 -4.6,13 -6.4,17.4 -8,13.6")], tint: ["l4", "l3", 0.3], over: 1 },
  { cut: [pen("5.4,19/ 5.6,21.4 7,20.4 7.8,22 9,20.2/ 8,19.4"), leaf(-4, 8, 7, 4, 8)], tint: "pen", over: 2 },
], x, y, by, flip);
const grass = (from: number, to: number, seed: number, tall: number) => {
  const roll = dice(seed);
  return times(Math.round((to - from) / 1.7), (i) => leaf(from + i * 1.7 + roll(), 1.4, tall * (0.55 + roll() * 0.6), 1.1, 90 + (roll() - 0.5) * 46));
};

/** What stands nearest the reader: the lip of the yard. */
export const yard = (): Piece[] => [
  { cut: [pen("-100,0/ 100,0/ 100,3/ 78,4.4 50,2.6 20,2 -20,2 -50,2.8 -76,4.6 -100,3.4/")], tint: ["l3", "l4", 0.3] },
  { cut: [...grass(-98, -72, 5, 8), ...grass(58, 98, 9, 9)], tint: ["l3", "l4", 0.12], over: -1 },
  ...pot(-86, 3, 0.86), ...pot(-71, 2, 0.6), ...hen(84, 3, 0.8, true), ...hen(70, 2.4, 0.4), ...hen(63, 2, 0.36, true),
];

export const stove = (): Piece[] => [
  { cut: [pen("-6,1/ 6,1/ 5,7 3.4,11 2,8.4 0.6,14.6 -1.4,9.4 -3.4,11.4 -5,6")], tint: "glow", over: 0, lit: true },
  { cut: [pen("-13,0/ -6.6,0/ -6.6,5 -4,8.6 0,9.8 4,8.6 6.6,5 6.6,0/ 13,0/ 12.4,9 10.4,14/ -10.4,14/ -12.4,9")], tint: ["l3", "l4", 0.3], over: 1 },
  { cut: [pen("-13,14.4 0,13.4 13,14.4 21,16.8/ 20.6,17.8/ 12.6,16 0,15.6 -13,16")], tint: "soak", over: 2 },
];
export const bread = (): Piece[] => [{ cut: [pen("-8,16.2 0,15.4 8,16.2 7,18 0,18.8 -7,18")], tint: "sheet" }, { cut: [ring(-3, 17.4, 0.9, 0.4), ring(2.4, 17.7, 1.1, 0.4)], tint: "l3", over: 1 }];

/* The fair */

const kite = (x: number, y: number, by: number, degrees: number, tint: Piece["tint"]): Piece[] => place([
  { cut: [pen("0,-9/ 7.4,1/ 0,9/ -7.4,1/")].map((l) => turn(l, degrees)), holes: [turn(ring(0, 1.4, 1.7), degrees)], tint },
  { cut: [pen("-0.4,-9/ 1.4,-14 -1,-19 1.6,-25/ 0,-19 2.4,-14 0.5,-9/")].map((l) => turn(l, degrees)), tint: "l4", over: -1 },
], x, y, by);

export const fairSky = (): Piece[] => [...sun(-10, 52, 14), cloud(-66, 60, 52, "sheet"), cloud(58, 66, 58, "sheet"), ...kite(-40, 78, 0.8, 24, "pen"), ...kite(38, 80, 0.62, -20, "l3")];

/** The prayer ground, all in white. */
export const idgah = (): Piece[] => {
  const tower = (x: number): Piece[] => [
    { cut: [pen(`${x - 5},0/ ${x + 5},0/ ${x + 3.6},52/ ${x + 5},53.4/ ${x + 5},56/ ${x + 3},56/ ${x + 2.8},63/ ${x + 4},64/ ${x - 4},64/ ${x - 2.8},63/ ${x - 3},56/ ${x - 5},56/ ${x - 5},53.4/ ${x - 3.6},52/`)], holes: [arch(x, 57, 2.6, 5), ...times(4, (i) => leaf(x, 12 + i * 10, 5, 2, 90))], tint: "l1" },
    { cut: [dome(x, 64, 7, 12)], tint: "l1" },
  ];
  return [
    { cut: [dome(0, 46, 32, 32), dome(-29, 38, 18, 20), dome(29, 38, 18, 20)], tint: ["l1", "l2", 0.55] },
    { cut: [crescent(0, 80.6, 2.6)], tint: "light" },
    { cut: [box(-44, 0, 44, 40)], holes: [arch(-31, 3, 11, 25), arch(31, 3, 11, 25), ...times(14, (i) => leaf(-39 + i * 6, 32.6, 4.4, 2.6, 90))], tint: "l1" },
    { cut: [times(23, (i) => [[-44 + i * 4, 40, 1], [-42 + i * 4, 44, 1], [-40 + i * 4, 40, 1]] as [number, number, 1][])].flat().slice(0, 22), tint: "l1" },
    ...tower(-52), ...tower(52),
    { cut: [box(-18, 0, 18, 47)], holes: [arch(0, 0.4, 22, 41), ...times(6, (i) => ring(-14.6, 6 + i * 7.4, 1.1)), ...times(6, (i) => ring(14.6, 6 + i * 7.4, 1.1))], tint: "sheet", over: 1 },
    { cut: [arch(0, 0, 21, 38)], holes: [arch(0, 0.4, 11, 24)], tint: ["l2", "l3", 0.3], over: 0.5 },
    { cut: [box(-100, 0, 100, 13)], holes: times(26, (i) => arch(-95 + i * 7.6, 2.4, 4, 8)), tint: ["l1", "l2", 0.5], over: -1 },
  ];
};

/** The turning part of the wheel, about 0,0. */
export const wheel = (): Piece[] => {
  const spoke = (a: number) => turn(box(-28, -0.5, 28, 0.5), a);
  return [
    { cut: [ring(0, 0, 28, 28, 20)], holes: [ring(0, 0, 26.4, 26.4, 20)], tint: "l4" },
    { cut: [ring(0, 0, 15, 15, 16)], holes: [ring(0, 0, 14, 14, 16)], tint: "l4" },
    { cut: times(4, (i) => spoke(i * 45)), tint: ["l4", "l3", 0.3] },
    { cut: times(8, (i) => turn(leaf(17, 0, 7, 3, 0), 22.5 + i * 45)), tint: "light", over: 1 },
    { cut: [ring(0, 0, 3.6)], tint: "pen", over: 1 },
  ];
};
export const wheelSeat = (): Piece[] => [
  { cut: [pen("-0.4,0/ 0.4,0/ 4.6,-7/ 3.6,-7/ 0,-1.4/ -3.6,-7/ -4.6,-7/")], tint: "l4" },
  { cut: [ring(-1.6, -4.4, 1.5), ring(1.9, -4.8, 1.4)], tint: "l5" },
  { cut: [pen("-6,-7/ 6,-7/ 4.4,-12 0,-13.4 -4.4,-12")], tint: "pen", over: 1 },
];
export const wheelFrame = (): Piece[] => [
  { cut: [pen("-19,0/ -15.6,0/ 1,42/ -1.4,43/"), pen("19,0/ 15.6,0/ -1,42/ 1.4,43/"), box(-12, 11, 12, 12.4)], tint: "l3" },
];

const scallops = (from: number, count: number, step: number, y: number, drop: number, pick: (i: number) => boolean) =>
  times(count, (i) => i).filter(pick).map((i): [number, number, 1?][] => [[from + i * step, y, 1], [from + (i + 1) * step, y, 1], [from + (i + 1) * step, y - drop, 1], [from + (i + 0.5) * step, y - drop * 1.7], [from + i * step, y - drop, 1]]);

/** The ironmonger's stall. He stands behind its counter. */
export const stallBack = (): Piece[] => [
  { cut: [box(23, 0, 26, 52), box(91, 0, 94, 52)], tint: "l4" },
  { cut: [box(20, 44.6, 97, 46)], tint: "l5", over: 1 },
];
export const stallFront = (): Piece[] => [
  { cut: [pen("16,56/ 101,56/ 94,70/ 25,70/")], tint: "l1", over: 1 },
  { cut: times(6, (i) => pen(`${16 + i * 14.2},56/ ${23 + i * 14.2},56/ ${30.6 + i * 11.5},70/ ${24.9 + i * 11.5},70/`)), tint: "pen", over: 2 },
  { cut: scallops(16, 12, 7.08, 56.4, 3.4, (i) => i % 2 === 1), tint: "l1", over: 3 },
  { cut: scallops(16, 12, 7.08, 56.4, 3.4, (i) => i % 2 === 0), tint: "pen", over: 3 },
];
export const counter = (): Piece[] => [
  { cut: [box(18, 0, 99, 17)], holes: times(9, (i) => ring(26.4 + i * 8, 8.4, 2.4)), tint: "l3" },
  { cut: times(9, (i) => leaf(26.4 + i * 8, 6.4, 4, 2.2, 90)), tint: "l1", over: -1 },
  { cut: [box(16, 17, 101, 19.4)], tint: "l4", over: 2 },
  { cut: [pen("27,19.4/ 39,19.4/ 41,24.6/ 25,24.6/"), pen("86,19.4/ 95,19.4/ 97.6,25 94,30/ 87,30/ 83.4,25"), box(89.4, 30, 91.6, 32)], tint: "soak", over: 1 },
];
/** One pair of tongs hanging from the bar. */
export const hangingTongs = (): Piece[] => TONGS.map((p) => ({ ...p, cut: p.cut.map((l) => move(turn(l, 180), 0, 0)), holes: p.holes?.map((l) => turn(l, 180)) }));

const clayHorse = (x: number, y: number, by: number): Piece[] => place([
  { cut: [pen("-8.6,0/ -5.4,0/ -5,5 -3,7.4 2,7.4 4,5 4.4,0/ 7.6,0/ 7.6,7 8,12 9.4,15.4 13.4,14.2/ 14.6,16.6 11.4,20.6 9.4,23.4/ 8,20.8 4,17.6 2.4,13.4 -4,12.8 -8,12 -11.4,8 -12,2.6/ -9.6,6.4")], tint: ["l3", "l4", 0.25] },
  { cut: [pen("2.2,14 3.6,18.6 8,21.6/ 6,17.4 4.4,12.6/"), pen("-3.6,7/ 1.4,7.2/ 1.8,13.6/ -4,13.2/")], tint: "pen", over: 1 },
  { cut: [ring(10, 18.6, 0.6)], tint: "sheet", over: 1 },
], x, y, by);
const sweets = (x: number): Piece[] => [
  { cut: times(4, (r) => times(5 - r, (i) => ring(x - 7.6 + i * 3.8 + r * 1.9, 6 + r * 3.1, 2, 2, 8))).flat(), tint: ["glow", "l3", 0.5] },
  { cut: [pen(`${x - 13},4/ ${x + 13},4/ ${x + 9},1.4/ ${x + 5},0/ ${x - 5},0/ ${x - 9},1.4/`)], tint: "l4", over: 1 },
];
export const fairFront = (): Piece[] => [
  { cut: [pen("-100,0/ 100,0/ 100,2/ 50,2.4 0,1.6 -50,2.4 -100,2/")], tint: ["l3", "l4", 0.3] },
  ...sweets(-84), ...clayHorse(-60, 1.4, 0.72), ...place(WATER_CARRIER, -44, 1.6, 0.52), ...clayHorse(88, 1.6, 0.6),
];
/** A rope of flags from a pole to the stall. */
export const flags = (): Piece[] => {
  const line = (x: number) => 64 - Math.sin(((x + 97) / 115) * Math.PI) * 9;
  const flag = (i: number): [number, number, 1][] => {
    const x = -96 + i * 8.7;
    return [[x + 0.6, line(x + 0.6), 1], [x + 7.4, line(x + 7.4), 1], [x + 4, line(x + 4) - 8.6, 1]];
  };
  const rope = times(14, (i) => -97 + i * 8.8);
  return [
    { cut: [box(-98.4, 0, -96.6, 67)], tint: "l4" },
    { cut: [[...rope.map((x): Point => [x, line(x) + 0.7]), ...rope.reverse().map((x): Point => [x, line(x) - 0.3])]], tint: "l4" },
    { cut: times(13, flag).filter((_, i) => i % 2 === 0), tint: "light", over: 1 },
    { cut: times(13, flag).filter((_, i) => i % 2 === 1), tint: "sheet", over: 1 },
  ];
};
