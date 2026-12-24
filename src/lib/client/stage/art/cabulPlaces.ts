import { arch, box, leaf, move, pen, place, ring, times, type Loop, type Piece } from "../cut";
import { cloud, dice, sprig, sun } from "./shared";

/** Autumn over Calcutta, and the elephant that Bhola saw in the clouds. */
export const autumnSky = (): Piece[] => [
  ...sun(30, 40, 15), cloud(-70, 74, 40, "sheet"), cloud(86, 70, 34, ["sheet", "haze", 0.5]),
  { cut: [pen("12,70/ 15,70/ 15.4,74/ 23,74/ 23.4,70/ 26.6,70/ 27,76 30,77 31.6,73.6 33.6,72.4 34.8,74 33.4,77 32.6,82 28.6,85 24,83.4 18,85 12.6,82.4 10.6,77")], tint: "sheet" },
];
const windows = (x: number, y: number, across: number, down: number, dx: number, dy: number, w: number, h: number): Loop[] =>
  times(across * down, (i) => arch(x + (i % across) * dx, y + Math.floor(i / across) * dy, w, h));
/** The lane: tall houses, close together. */
export const lane = (): Piece[] => [
  { cut: [box(-100, 0, -62, 62), box(-40, 0, -8, 50), box(-6, 0, 24, 66), box(56, 0, 78, 46)], holes: [...windows(-30, 10, 2, 3, 12, 13, 5, 9), ...windows(2, 10, 2, 4, 12, 13.6, 5, 9), ...windows(62, 8, 2, 3, 10, 12, 4.6, 8)], tint: ["l1", "l2", 0.9] },
  { cut: [pen("-42,50/ -6,50/ -6,53/ -42,53/"), pen("-8,66/ 26,66/ 26,69/ -8,69/"), pen("54,46/ 80,46/ 80,49/ 54,49/")], tint: ["l2", "l3", 0.4], over: 1 },
  { cut: [box(24, 0, 56, 56), box(78, 0, 100, 60)], holes: [...windows(32, 9, 2, 3, 15, 15, 6, 11), ...windows(84, 9, 2, 4, 10, 13, 4.6, 8)], tint: ["l2", "l3", 0.3], over: 0.6 },
  { cut: [pen("22,56/ 58,56/ 58,59.4/ 22,59.4/"), pen("76,60/ 102,60/ 102,63/ 76,63/")], tint: ["l3", "l4", 0.1], over: 1 },
];
const shutter = (x: number, y: number): Piece[] => [
  { cut: [box(x - 7, y, x - 0.4, y + 24), box(x + 14.4, y, x + 21, y + 24)], holes: [...times(7, (i) => box(x - 5.8, y + 2 + i * 3.1, x - 1.6, y + 3.4 + i * 3.1)), ...times(7, (i) => box(x + 15.6, y + 2 + i * 3.1, x + 19.8, y + 3.4 + i * 3.1))], tint: "pen", over: 2 },
];
const crow = (x: number, y: number, by: number, flip = false): Piece[] => place([
  { cut: [pen("-1.4,0/ -0.8,0/ 0,4/ -0.7,4/"), pen("1.6,0/ 2.2,0/ 2,4/ 1.3,4/")], tint: "l5" },
  { cut: [pen("-12,3/ -7,6.4 -4,10 1,12 4.6,15.6 8.4,15.6 10,13.6/ 14.6,12.4/ 10,11.6/ 8,7.6 4,3.8 -2,3 -7,4.4/")], tint: "l5", over: 1 }, { cut: [ring(8, 13.6, 0.6)], tint: "sheet", over: 2 },
], x, y, by, flip);
/** His study, open to the road, with the verandah above it. */
export const study = (): Piece[] => [
  { cut: [box(-97, 0, -14, 76)], holes: [box(-90, 1, -22, 38), box(-86, 49, -72, 73), box(-46, 49, -32, 73)], tint: ["l1", "l2", 0.4], over: 1 },
  { cut: [box(-91, 0, -21, 39)], tint: ["l3", "l2", 0.2], over: -1 },
  { cut: [box(-87, 48, -71, 74), box(-47, 48, -31, 74)], tint: "glow", over: -1, lit: true },
  ...shutter(-86, 49), ...shutter(-46, 49),
  { cut: [box(-100, 40, -11, 44), box(-100, 76, -11, 80)], tint: "l3", over: 3 },
  { cut: [...times(22, (i) => leaf(-97 + i * 4, 44, 7, 2.6, 90)), box(-100, 50.6, -11, 52)], tint: "l4", over: 4 },
  { cut: [box(-94, 0, -89, 40), box(-23, 0, -18, 40)], holes: [box(-92, 6, -91, 34), box(-21, 6, -20, 34)], tint: "sheet", over: 4 },
  // The crow that Ramdayal calls a krow.
  ...crow(-59, 52, 0.72).map((p) => ({ ...p, over: (p.over ?? 0) + 4 })),
  // Books, on the wall behind him.
  { cut: times(12, (i) => box(-52 + i * 2.2, 24, -50.2 + i * 2.2, 30 + ((i * 7) % 5) * 0.7)), tint: "pen", over: 0 }, { cut: [box(-54, 22.6, -24, 24)], tint: "l4", over: 0 },
];
export const palm = (): Piece[] => {
  const frond = (a: number, long: number): Loop[] => sprig(78, 66, long, a, 8, 2.4);
  return [
    { cut: [pen("83,0/ 91,0/ 87.4,20 82.4,44 79.6,67/ 76.6,67/ 79.4,44 83.6,20")], holes: times(8, (i) => leaf(83.4 - i * 0.4 + (i < 3 ? 1.6 - i * 0.6 : 0), 12 + i * 6.4, 2.6, 0.9, 10)), tint: "l4" },
    { cut: [...frond(8, 27), ...frond(52, 23), ...frond(128, 23), ...frond(172, 27)], tint: "l3", over: 1 },
    { cut: [...frond(-24, 23), ...frond(30, 26), ...frond(90, 20), ...frond(150, 26), ...frond(204, 23)], tint: ["l3", "l4", 0.44], over: 2 },
    { cut: [ring(76, 63.6, 2.6), ring(80, 63, 2.6), ring(78, 61.4, 2.4)], tint: "light", over: 3 },
  ];
};
/** His table, with the seventeenth chapter on it. */
export const writingTable = (): Piece[] => [
  { cut: [box(-84, 0, -81, 17), box(-39, 0, -36, 17)], tint: "l5" },
  { cut: [box(-87, 17, -33, 19.6)], tint: "l4", over: 1 }, { cut: [box(-83, 12, -37, 17)], holes: [ring(-60, 14.4, 0.9)], tint: ["l4", "l3", 0.24], over: 0.6 },
  { cut: [pen("-56,19.6/ -40,19.6/ -39,21/ -56,21/"), pen("-55,21/ -41,21/ -41,22.2/ -55,22.2/")], tint: "sheet", over: 2 },
  { cut: [pen("-82,19.6/ -75,19.6/ -75.6,23.6/ -76.6,24.6/ -76.6,26/ -80.4,26/ -80.4,24.6/ -81.4,23.6/")], tint: "pen", over: 2 },
];
const plant = (x: number, by: number): Piece[] => place([
  { cut: times(7, (i) => leaf(0, 8, 15, 4, 30 + i * 20)), tint: ["l3", "l4", 0.4] }, { cut: [pen("-5,8.6/ 5,8.6/ 4,0/ -4,0/")], tint: "pen", over: 1 },
], x, 2, by);
const kerb: Piece = { cut: [pen("-100,0/ 100,0/ 100,3/ 60,2.6 20,2 -20,2 -60,2.6 -100,3/")], tint: ["l3", "l4", 0.3] };
export const laneFront = (): Piece[] => [kerb, ...plant(-90, 1), ...plant(-78, 0.7), ...crow(10, 2.2, 0.62)];

/** What is in the bag, if you ask Rahmun. */
export const elephant = (): Piece[] => [
  { cut: [pen("-19,0/ -11,0/ -10,10 3,10 4,0/ 12,0/ 13,12 17,15 20,11 20,4 23.4,0.6 28,2/ 26,5.4 24,9 24.4,18 21,26 13,29 6,27.4 -2,30 -13,28 -20,19")], tint: ["l3", "l2", 0.3], over: 1 },
  { cut: [pen("4,27/ 9,28.6 13,24 12.6,15 8,10.6 3.4,14 1.6,21")], tint: ["l3", "l4", 0.24], over: 2 },
  { cut: [pen("-15,29/ -2,30.4/ 0,17/ -13,15/")], holes: times(3, (i) => ring(-10.6 + i * 4.2, 20 + i * 0.4, 1)), tint: "pen", over: 2 },
  { cut: [pen("-20,20/ -24,14 -23.6,8/ -22.4,14 -18.8,17/")], tint: "l4" }, { cut: [ring(17.4, 20.6, 0.9)], tint: "l5", over: 2 },
  { cut: [pen("18.6,11.4/ 24.8,9 28,11.6/ 24.6,11.6 19.6,14.4/")], tint: "sheet", over: 2 },
];

/* The wedding */

const garland = (x0: number, x1: number, y: number, drop: number, count: number): Loop[] =>
  times(count, (i) => ring(x0 + ((x1 - x0) * i) / (count - 1), y - Math.sin((i / (count - 1)) * Math.PI) * drop, 1.7, 1.7, 8));
export const courtyard = (): Piece[] => [
  { cut: [box(-100, 0, 100, 60)], holes: [...times(7, (i) => arch(-84 + i * 28, 0.4, 18, 36)), ...times(14, (i) => arch(-91 + i * 14, 43, 6.4, 12))], tint: ["l1", "l2", 0.7] },
  { cut: times(14, (i) => arch(-91 + i * 14, 42.6, 7, 12.6)), tint: "glow", over: -1, lit: true }, { cut: [box(-98, 0, 98, 38)], tint: ["l2", "l3", 0.5], over: -1 },
  { cut: [box(-102, 38, 102, 41), box(-102, 58, 102, 62)], tint: "l3", over: 1 },
];
/** The canopy, slung on its bamboo poles. */
export const canopy = (): Piece[] => {
  const pole = (x: number): Piece[] => [
    { cut: [box(x - 1.6, 0, x + 1.6, 76)], tint: "l3" }, { cut: times(5, (i) => box(x - 2, 11 + i * 13, x + 2, 12.4 + i * 13)), tint: "l4", over: 1 },
    { cut: times(9, (i) => leaf(x, 6 + i * 7.6, 6, 3.4, i % 2 ? 40 : 140)), tint: ["l3", "l4", 0.4], over: 2 },
  ];
  const flap = (i: number): Loop => [[-96 + i * 12, 74, 1], [-84 + i * 12, 74, 1], [-84 + i * 12, 67, 1], [-90 + i * 12, 62.4], [-96 + i * 12, 67, 1]];
  return [
    ...pole(-90), ...pole(90),
    { cut: [pen("-100,74/ 100,74/ 78,88 40,82 0,92 -40,82 -78,88/")], tint: "pen", over: 2 },
    { cut: [pen("-70,74/ -40,82/ -12,74/"), pen("12,74/ 40,82/ 70,74/")], tint: "light", over: 3 },
    { cut: times(16, flap).filter((_, i) => i % 2 === 0), tint: "sheet", over: 3 }, { cut: times(16, flap).filter((_, i) => i % 2 === 1), tint: "light", over: 3 },
    { cut: [...garland(-88, -30, 63, 11, 19), ...garland(-30, 30, 63, 13, 19), ...garland(30, 88, 63, 11, 19)], tint: "glow", over: 4 },
    { cut: [-30, 30].flatMap((x) => times(7, (i) => ring(x, 62 - i * 3, 1.7, 1.7, 8))), tint: "pen", over: 5 },
  ];
};
/** Brass lamps and a pot with mango leaves, at the lip of the courtyard. */
export const courtFront = (): Piece[] => {
  const lamp = (x: number): Piece[] => [
    { cut: [pen(`${x - 5},2/ ${x + 5},2/ ${x + 1.6},4.6 ${x + 1},15/ ${x + 6},17/ ${x - 6},17/ ${x - 1},15/ ${x - 1.6},4.6`)], tint: "l3" },
    { cut: [pen(`${x},24/ ${x + 2.2},19.4 ${x},17 ${x - 2.2},19.4`)], tint: "glow", over: 1, lit: true },
  ];
  const pot = (x: number): Piece[] => [
    { cut: times(5, (i) => leaf(x, 15, 11, 4.4, 42 + i * 24)), tint: ["l3", "l4", 0.5] }, { cut: [ring(x, 18.4, 4)], tint: ["l3", "l4", 0.2], over: 1 },
    { cut: [pen(`${x - 4},2/ ${x + 4},2/ ${x + 8.6},7 ${x + 7},12.6 ${x + 3.6},14/ ${x + 5},16/ ${x - 5},16/ ${x - 3.6},14/ ${x - 7},12.6 ${x - 8.6},7`)], tint: "pen", over: 2 },
    { cut: times(4, (i) => ring(x - 4.4 + i * 2.9, 8, 0.8, 0.8, 8)), tint: "sheet", over: 3 },
  ];
  return [kerb, ...pot(-88), ...pot(88), ...lamp(-70), ...lamp(70), { cut: times(9, (i) => leaf(-24 + i * 6, 0.6, 5, 3, 90)), tint: "sheet", over: 1 }];
};

/* Afghanistan */

export const mountainSky = (): Piece[] => [...sun(-24, 52, 16), cloud(58, 70, 54, "sheet"), cloud(-80, 60, 34, "sheet")];
export const farPeaks = (): Piece[] => [
  { cut: [pen("-100,0/ 100,0/ 100,50/ 84,62/ 70,46/ 58,54/ 36,76/ 18,50/ 6,58/ -10,40/ -30,52/ -52,72/ -70,50/ -84,58/ -100,42/")], tint: ["l1", "l2", 0.9] },
  { cut: [pen("36,76/ 27,63/ 32,65 35,61 39,66 44,63 48,64.4/"), pen("-52,72/ -61.6,60.6/ -57,62 -53,58 -49,62 -42,62.8/"), pen("84,62/ 77,54/ 82,56 86,53 92,56/")], tint: "sheet", over: 1 },
];
export const nearPeaks = (): Piece[] => [
  { cut: [pen("-100,0/ 100,0/ 100,34/ 82,42/ 62,28/ 48,33/ 30,18 10,12 -14,14 -34,24/ -50,38/ -68,28/ -86,44/ -100,36/")], tint: ["l2", "l3", 0.5] },
  { cut: [pen("82,42/ 72,30/ 78,20 84,12/ 92,0/ 100,0/ 100,34/"), pen("-86,44/ -78,30/ -84,18 -78,6/ -80,0/ -100,0/ -100,36/"), pen("-50,38/ -46,26/ -52,14 -44,0/ -30,0/ -22,14 -34,24/")], tint: ["l3", "l2", 0.2], over: 1 },
];
const camel = (x: number, y: number, by: number): Piece[] => place([
  { cut: [pen("-10,0/ -8,0/ -7,12/ -4,14 4,14 6.6,11/ 6.4,0/ 8.6,0/ 9.4,14/ 12,17 15.6,24/ 20.4,24.4 21,22.4/ 17.6,21.6 15,14 11,10.6/ 9,17 5,18.6 1,25 -3,25 -6,18.6 -10.6,16 -11,9/")], tint: "l4" },
  { cut: [pen("-6,18/ 6,18/ 5,12/ -5,12/")], tint: "pen", over: 1 },
], x, y, by);
/** The camels, coming down with the merchandise. */
export const caravan = (): Piece[] => [
  { cut: [pen("-100,0/ 100,0/ 100,12/ 74,15 40,9 10,8 -30,11 -70,8 -100,12/")], tint: ["l3", "l4", 0.12] }, ...camel(-84, 9, 0.62), ...camel(-66, 8.4, 0.62), ...camel(-49, 9, 0.62),
];
/** Rahmun's own house, with a light in it. */
export const mudHouse = (): Piece[] => [
  { cut: [box(59, 1, 87, 26)], tint: "glow", over: -1, lit: true },
  { cut: [pen("52,0/ 96,0/ 94,34/ 54,34/")], holes: [arch(66, 0.4, 11, 22), arch(84, 12, 6, 9)], tint: ["l2", "l3", 0.7] },
  { cut: [box(50, 33, 98, 36.4), ...times(7, (i) => ring(55 + i * 6.4, 31, 1.1, 1.1, 8))], tint: "l4", over: 1 },
  { cut: times(6, (i) => leaf(87 + (i % 2) * 2.2, 27 - i * 2.4, 4, 2.6, 270)), tint: "pen", over: 2 },
];
export const mountainFront = (): Piece[] => {
  const roll = dice(21);
  return [
    kerb, { cut: times(34, (i) => leaf((i < 17 ? -98 : 60) + (i % 17) * 2.2, 1, 5 + roll() * 5, 1.4, 90 + (roll() - 0.5) * 50)), tint: ["l3", "l4", 0.2], over: -1 },
    { cut: [pen("-90,2/ -74,2/ -76,9 -83,11 -89,7"), pen("76,2/ 90,2/ 88,8 82,9.6 77,7")], tint: "l3" },
    { cut: [move(pen("-7,0/ 7,0/ 5,4 0,6 -5,4"), -68, 2)], tint: ["l3", "l4", 0.4] },
  ];
};
