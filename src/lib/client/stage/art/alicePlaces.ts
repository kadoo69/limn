import { arch, box, leaf, move, pen, place, ring, size, times, turn, type Loop, type Piece, type Tint } from "../cut";
import { cloud, dice, sprig, sun } from "./shared";
import { cup } from "./alicePeople";

export const lateSky = (): Piece[] => [...sun(-14, 30, 17), cloud(-4, 62, 46, "sheet"), cloud(-84, 72, 40, "sheet"), cloud(66, 46, 40, ["sheet", "haze", 0.5])];

/** Hills and a hedge, far enough off to be pale. */
export const hills = (): Piece[] => [
  { cut: [pen("-100,0/ 100,0/ 100,24/ 80,29 58,22 36,27 12,18 -10,22 -34,16 -100,20/")], tint: ["l1", "l2", 0.8] },
  { cut: [pen("-100,0/ 100,0/ 100,15/ 92,18 84,15 76,19 66,15.4 58,19 48,15 40,18 30,14 22,17 12,13 2,16 -8,12 -20,15 -32,12 -100,14/")], tint: ["l2", "l3", 0.4], over: 1 },
];

const WALL: Tint = ["l1", "l2", 0.7];
const pane = (x: number, y: number): Piece[] => [
  { cut: [ring(x, y, 5.4)], tint: "glow", over: -1, lit: true },
  { cut: [ring(x, y, 6.6)], holes: [ring(x, y, 5)], tint: "l3", over: 1 },
  { cut: [box(x - 0.5, y - 5.2, x + 0.5, y + 5.2), box(x - 5.2, y - 0.5, x + 5.2, y + 0.5)], tint: "l3", over: 0.5 },
];
/** The March Hare's house: chimneys like ears, and a roof thatched with fur. */
export const hareHouse = (): Piece[] => {
  const ear = (x: number, tilt: number): Piece[] => {
    const put = (l: Loop) => move(turn(l, tilt), x, 58);
    return [
      { cut: [put(pen("-6,0/ 6,0/ 7.4,12 5.4,26 0,36/ -5.4,26 -7.4,12"))], tint: "l3", over: -1 },
      { cut: [put(pen("-3,3/ 3,3/ 4,12 2.8,23 0,30/ -2.8,23 -4,12"))], tint: "blush", over: 0 },
    ];
  };
  const tufts = (y: number, from: number, to: number, count: number): Loop[] => times(count, (i) => leaf(from + ((to - from) * i) / (count - 1), y, 5.4, 1.5, 262 + i * 2));
  return [
    ...ear(-73, 10), ...ear(-49, -12),
    { cut: [pen("-93,0/ -29,0/ -31,36/ -91,36/")], holes: [ring(-79, 21, 6), ring(-43, 21, 6), arch(-61, 0.4, 13, 24)], tint: WALL },
    { cut: [box(-68, 0.4, -54, 24)], tint: "l4", over: -1 }, ...pane(-79, 21), ...pane(-43, 21),
    { cut: [pen("-100,31/ -96,42 -87,54 -74,63 -60,65.6 -46,63 -34,54 -26,42 -22,31/ -25.6,33/ -28.6,29.6/ -32,32.6/ -36,28.6/ -40,32/ -44.6,28.4/ -49,32/ -54,28.6/ -59,32.4/ -64,28.6/ -69,32/ -74,28.4/ -78.6,32/ -83,28.6/ -87,32.4/ -91,29.4/ -95,33/")],
      holes: [...tufts(42, -90, -32, 9), ...tufts(51, -82, -40, 7), ...tufts(59, -72, -50, 4)], tint: ["l3", "l4", 0.12], over: 2 },
  ];
};

/** A crown of leaves in the round, scattered the same way every time. */
const crown = (seed: number, n: number, x: number, y: number, rx: number, ry: number) => {
  const roll = dice(seed);
  return times(n, (i) => {
    const a = (i / n) * Math.PI * 2 + roll() * 0.5;
    const r = 0.3 + roll() * 0.7;
    return sprig(x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r, 11 + roll() * 5, (a * 180) / Math.PI + (roll() - 0.5) * 60, 5, 3.1);
  }).flat();
};
/** The tree the table stands under, with one long bough over it. */
export const teaTree = (): Piece[] => [
  { cut: [...crown(7, 15, 74, 66, 20, 13), ...crown(3, 8, 32, 71, 13, 6)], tint: ["l3", "l2", 0.24], over: -1 },
  { cut: [pen("70,0/ 93,0/ 87,6 84,18 84.4,32 90,44 99,54/ 88,50.6 81,44 79,56 82,70/ 75,60 73.4,49 66,58 54,65 38,69 20,70/ 38,65 54,58.6 64,49 70,38 72.6,24 73,10")], holes: [pen("76.6,14/ 78.4,22 77.6,30/ 75.8,22"), pen("80,8/ 81,14 80,21/ 79,14")], tint: "l4" },
  { cut: [...crown(19, 13, 76, 68, 19, 11), ...crown(5, 7, 30, 72, 12, 5)], tint: "l3", over: 1 },
  { cut: [...crown(23, 8, 78, 70, 15, 8), ...crown(29, 4, 34, 73, 9, 4)], tint: ["l3", "l4", 0.5], over: 2 },
];

/** The Hatter's watch, hung from the bough. It is always six o'clock. */
export const watch = (x: number, y: number): Piece[] => [
  { cut: [box(x - 0.25, y + 11, x + 0.25, 70)], tint: "l4", over: 2 },
  { cut: [ring(x, y + 11, 2)], holes: [ring(x, y + 11, 1.1)], tint: "l4", over: 3 },
  { cut: [ring(x, y, 9.4, 9.4, 16)], tint: "pen", over: 3 }, { cut: [ring(x, y, 7.6, 7.6, 16)], tint: "sheet", over: 4 },
  { cut: times(12, (i) => turn(box(x - (i % 3 ? 0.18 : 0.36), y + 5.4, x + (i % 3 ? 0.18 : 0.36), y + 6.9), i * 30, x, y)), tint: "l5", over: 5 },
  { cut: [pen(`${x - 0.35},${y}/ ${x + 0.35},${y}/ ${x},${y + 5.6}/`), pen(`${x - 0.6},${y}/ ${x + 0.6},${y}/ ${x},${y - 4.2}/`), ring(x, y, 0.9)], tint: "l5", over: 6 },
];

/** The large arm-chair at one end of the table. */
export const armChair = (): Piece[] => [
  { cut: [pen("-19,0/ 19,0/ 20,30 23,44 20,58 11,63 0,61 -11,63 -20,58 -23,44 -20,30")], tint: ["pen", "l5", 0.12] },
  { cut: [pen("-13,12/ 13,12/ 14.6,30 16.4,44 14,53 8,56 0,54.4 -8,56 -14,53 -16.4,44 -14.6,30")], holes: [ring(-7, 45, 0.9), ring(7, 45, 0.9), ring(0, 38, 0.9), ring(-7, 31, 0.9), ring(7, 31, 0.9)], tint: "light", over: 1 },
];
/** A plain chair back, for nobody. */
const chairBack = (x: number): Piece[] => [{ cut: [pen(`${x - 7},0/ ${x + 7},0/ ${x + 7.6},34 ${x + 5},40 ${x},42 ${x - 5},40 ${x - 7.6},34`)], holes: [pen(`${x - 4},22/ ${x + 4},22/ ${x + 4.4},33 ${x},37 ${x - 4.4},33`)], tint: "l4" }];
export const emptyChairs = (): Piece[] => [...chairBack(-8), ...chairBack(36)];

const pot = (x: number, y: number, by: number, tint: Tint, trim: Tint, flip = false): Piece[] => place([
  { cut: [pen("-9,12/ -15,13 -16,8 -12,3.6 -8,3.4/ -8.6,5.2/ -12,6 -13.4,8.8 -12,10.6 -9,9.8/")], tint },
  { cut: [pen("8,5/ 12.6,6.4 14.4,11 17,14.6/ 14.8,15.6/ 11.8,12.6 10.6,10 8,9.6/")], tint },
  { cut: [pen("-5.4,0/ 5.4,0/ 5.6,1/ 9.4,4 10.4,8.4 8.6,12.6 5,14.6/ -5,14.6/ -8.6,12.6 -10.4,8.4 -9.4,4 -5.6,1/")], tint, over: 1 },
  { cut: [pen("-5.4,14.4/ 5.4,14.4/ 3.4,17 0,18 -3.4,17"), ring(0, 19, 1.4), pen("-10.2,9.4/ 10.2,9.4/ 10.4,7.6/ -10.4,7.6/")], tint: trim, over: 2 },
], x, y, by, flip);
const cakes = (x: number, y: number): Piece[] => [
  { cut: [box(x - 0.6, y, x + 0.6, y + 14), pen(`${x - 5},${y}/ ${x + 5},${y}/ ${x + 2},${y + 1.6} ${x - 2},${y + 1.6}`)], tint: "l4" },
  { cut: [box(x - 11, y + 5, x + 11, y + 6.2), box(x - 7.6, y + 13.4, x + 7.6, y + 14.6)], tint: "sheet", over: 2 },
  { cut: [...times(4, (i) => pen(`${x - 9.6 + i * 5},${y + 6.2}/ ${x - 5.8 + i * 5},${y + 6.2}/ ${x - 5.4 + i * 5},${y + 9} ${x - 7.7 + i * 5},${y + 11} ${x - 10 + i * 5},${y + 9}`)), ...times(2, (i) => pen(`${x - 5.4 + i * 6},${y + 14.6}/ ${x - 0.6 + i * 6},${y + 14.6}/ ${x - 0.4 + i * 6},${y + 17.6} ${x - 3 + i * 6},${y + 19.6} ${x - 5.6 + i * 6},${y + 17.6}`))], tint: "l3", over: 1 },
  { cut: [...times(4, (i) => ring(x - 7.7 + i * 5, y + 11, 1)), ...times(2, (i) => ring(x - 3 + i * 6, y + 19.6, 1.1))], tint: "pen", over: 2 },
];
const TOP = 23;
/** The long table, laid for a great many more than four. */
export const table = (): Piece[] => {
  const drop = times(24, (i): Loop => [[-94 + i * 7.84, TOP - 1, 1], [-94 + (i + 1) * 7.84, TOP - 1, 1], [-94 + (i + 1) * 7.84, 13.4, 1], [-94 + (i + 0.5) * 7.84, 9.6], [-94 + i * 7.84, 13.4, 1]]);
  return [
    { cut: [box(-86, 0, -82.6, TOP - 1), box(82.6, 0, 86, TOP - 1), box(-30, 0, -27, TOP - 1), box(27, 0, 30, TOP - 1)], tint: "l4" },
    { cut: [box(-90, 11.6, 90, TOP - 1)], tint: ["l1", "l2", 0.5], over: 1 },
    { cut: drop, holes: times(24, (i) => leaf(-90.1 + i * 7.84, 12.4, 4, 2, 90)), tint: "l1", over: 2 },
    { cut: [box(-96, TOP - 2, 96, TOP)], tint: "sheet", over: 3 },
    { cut: [box(-94, 18.6, 94, 19.8)], tint: "pen", over: 3 },
  ];
};
/** Everything on it. */
export const teaThings = (): Piece[] => [
  ...pot(-10, TOP, 0.92, "pen", "l5"), ...cakes(42, TOP), ...place(cup("sheet", "l3"), 14, TOP, 0.72), ...place(cup("light", "sheet"), -88, TOP, 0.72),
  ...times(3, (i) => place(cup("sheet", i % 2 ? "l3" : "pen"), 27 + (i % 2) * 0.9, TOP + i * 5.2, 0.66)).flat(),
  ...place([{ cut: [pen("-7,0/ 7,0/ 8,3.6 5.6,8 0,9.6 -6,8 -8,3.6")], tint: "l3" }, { cut: [pen("-6.4,4/ -2,6.4/ -1.4,5.4/ -5.8,3/"), pen("-1,5/ 3.4,7.4/ 4,6.4/ -0.4,4/")], tint: "l1", over: 1 }], -56, TOP, 0.8),
  ...place(cup("sheet", "pen"), 80, TOP, 0.72),
];
const bloom = (x: number, y: number, r: number, tint: Tint): Piece[] => [
  { cut: [box(x - 0.3, 0, x + 0.3, y)], tint: "l4", over: -1 },
  { cut: times(7, (i) => leaf(x, y, r, r * 0.62, i * 51.4)), tint }, { cut: [ring(x, y, r * 0.28)], tint: "l4", over: 1 },
];
const blades = (from: number, to: number, seed: number, tall: number) => {
  const roll = dice(seed);
  return times(Math.round((to - from) / 1.8), (i) => leaf(from + i * 1.8 + roll(), 1, tall * (0.5 + roll() * 0.6), 1.3, 90 + (roll() - 0.5) * 50));
};
const lawn: Piece = { cut: [pen("-100,0/ 100,0/ 100,2.6/ 74,4 48,2.4 20,1.8 -20,1.8 -50,2.6 -76,4.2 -100,3/")], tint: ["l3", "l4", 0.24] };
export const teaFront = (): Piece[] => [
  lawn, { cut: [...blades(-98, -66, 5, 9), ...blades(56, 98, 8, 9)], tint: ["l3", "l4", 0.1], over: -1 },
  ...bloom(-90, 10, 4.4, "pen"), ...bloom(-80, 7, 3.4, "light"), ...bloom(90, 9, 4, "light"), ...bloom(67, 6.6, 3.2, "pen"),
  ...place(cup("sheet", "pen").map((p) => ({ ...p, cut: p.cut.map((l) => turn(l, -68, 0, 4)), holes: p.holes?.map((l) => turn(l, -68, 0, 4)) })), 78, 1.4, 0.8),
];

/* The wood */

export const duskSky = (): Piece[] => [...sun(-34, 34, 15), cloud(40, 66, 50, ["sheet", "haze", 0.6]), cloud(-80, 70, 36, ["sheet", "haze", 0.6])];
const trunk = (x: number, wide: number, tall: number, lean: number): Loop => {
  const w = wide / 2;
  return [[x - w * 1.7, 0, 1], [x + w * 1.7, 0, 1], [x + w * 1.05, tall * 0.1], [x + w + lean * 0.5, tall * 0.5], [x + w * 0.8 + lean, tall, 1], [x - w * 0.8 + lean, tall, 1], [x - w + lean * 0.5, tall * 0.5], [x - w * 1.05, tall * 0.1]];
};
const canopy = (seed: number, from: number, to: number, y: number, n: number) => {
  const roll = dice(seed);
  return times(n, (i) => sprig(from + ((to - from) * i) / (n - 1), y + roll() * 9, 12 + roll() * 7, -90 + (roll() - 0.5) * 120, 5, 3.1)).flat();
};
export const farWood = (): Piece[] => [
  { cut: [trunk(-88, 7, 78, 2), trunk(-64, 5, 74, -2), trunk(-14, 5, 72, 1), trunk(12, 6, 78, -2), trunk(70, 5, 74, 2), trunk(92, 7, 80, -2)], tint: ["l2", "l3", 0.24] },
  { cut: [...canopy(13, -96, 96, 74, 26), ...canopy(17, -96, 96, 82, 18)], tint: ["l2", "l3", 0.34], over: 1 },
  { cut: [pen("-100,0/ 100,0/ 100,9/ 70,12 40,8 10,10.6 -20,7 -56,11 -100,8/")], tint: ["l2", "l3", 0.5], over: 1 },
];
export const nearWood = (): Piece[] => [
  { cut: [trunk(-76, 10, 84, 5), trunk(-46, 7, 80, -4), trunk(86, 10, 84, -4)], tint: ["l3", "l4", 0.34] },
  { cut: [...canopy(31, -98, -34, 80, 13), ...canopy(33, -94, -40, 90, 8), ...canopy(37, 66, 98, 80, 7), ...canopy(39, 70, 98, 90, 5)], tint: "l3", over: 1 },
];
/** The tree with a door leading right into it. */
export const doorTree = (): Piece[] => [
  { cut: [box(-9, 0.4, 9, 34)], tint: "glow", over: -1, lit: true },
  { cut: [pen("-34,0/ 34,0/ 24,4 19,14 18,34 20,54 26,70 38,82/ 24,76 14,66 9,84/ 2,84/ 1,66 -8,76 -22,86/ -16,70 -18.6,52 -18,30 -20,12 -25,4")],
    holes: [arch(0, 0.4, 16, 32), pen("13,40/ 14.4,48 13,57/ 11.4,48"), pen("-13,40/ -11.6,50 -13,60/ -14.6,50"), pen("3,44/ 4.4,52 3,60/ 1.6,52")], tint: "l4" },
  { cut: [arch(0, 0, 21, 37)], holes: [arch(0, 0.4, 15.4, 31.4)], tint: ["l3", "l4", 0.3], over: 1 },
  { cut: [...canopy(41, -36, 42, 84, 15), ...canopy(43, -28, 34, 93, 10)], tint: ["l3", "l4", 0.42], over: 2 },
];
export const door = (): Piece[] => [
  { cut: [arch(0, 0.6, 15.4, 31)], holes: [ring(0, 22, 2.4), ...times(2, (i) => pen(`${-2.8 + i * 5.2},1.6/ ${-2.4 + i * 5.2},1.6/ ${-2.4 + i * 5.2},17/ ${-2.8 + i * 5.2},17/`))], tint: "pen" },
  { cut: [ring(4.8, 13, 1.1)], tint: "l1", over: 1 },
];
const mushroom = (x: number, by: number, tint: Tint): Piece[] => place([
  { cut: [pen("-2.4,0/ 2.4,0/ 1.8,5 2.2,10/ -2.2,10/ -1.8,5")], tint: "l1" },
  { cut: [pen("-9,9/ 9,9/ 7.6,14 0,18 -7.6,14")], holes: [ring(-3.4, 12.4, 1.2), ring(2, 14.4, 1.4), ring(5, 11.4, 0.9)], tint, over: 1 },
], x, 1.4, by);
export const woodFront = (): Piece[] => [
  lawn, { cut: [...blades(-98, -52, 15, 11), ...blades(64, 98, 18, 10)], tint: ["l3", "l4", 0.1], over: -1 },
  { cut: [...times(4, (i) => sprig(-88 + i * 1.4, 1, 17, 48 + i * 26, 5, 3)), ...times(3, (i) => sprig(88, 1, 15, 60 + i * 30, 5, 3))].flat(), tint: ["l3", "l4", 0.5] },
  ...mushroom(-64, 0.9, "pen"), ...mushroom(-55, 0.54, "light"), ...mushroom(72, 0.7, "pen"),
];
export const emblemHat = (): Piece[] => [{ cut: [size(pen("-19,0/ -10,-3.4 10,-3.4 19,0/ 12,2 10.6,2.4/ 14,24/ 0,26.4 -14,24/ -10.6,2.4/ -12,2"), 1.1)].map((l) => move(l, 0, -18)), holes: [turn(box(2, -14, 10, -3), -8, 6, -8)], tint: "l1" }];
