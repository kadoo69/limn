import { box, leaf, mirror, move, pen, place, ring, size, times, turn, type Loop, type Piece, type Tint } from "../cut";

/** Looking the other way, on the same spot. */
const mirrored = (pieces: Piece[]): Piece[] => pieces.map((p) => ({ ...p, cut: p.cut.map((l) => mirror(l, 50)), holes: p.holes?.map((l) => mirror(l, 50)) }));

const SKIN: Tint = ["l3", "l4", 0.62];
const SKIN_FAR: Tint = ["l3", "l4", 0.78];

/** A child's face from the side, standing on the neck at 0,0 and looking right. */
const CHILD = pen("4,-3/ 4.8,1 7,2.6 10.4,3 12.4,5.2 11.8,7 13,8.2 12.2,9.4 12.8,10.4 14.8,11.6 13,13.6 13.6,17 12.4,23 3,27.8 -7,24.6 -10.4,17 -8.4,9.6 -4.6,5 -4.6,-3/");

/** A lowered eye: the lid and its lashes. */
const lid = (x: number, y: number, by = 1): Piece => ({ cut: [size(pen(`${x - 2.2},${y + 0.9}/ ${x},${y - 0.6} ${x + 2.4},${y + 0.5}/ ${x + 0.2},${y - 1.9}`), by, x, y)], tint: "l5", over: 4 });

interface Boy { coat: Tint; trousers: Tint; far: Tint; cap: Loop; capTint: Tint; trim: Tint; arm: Piece[]; shoes?: boolean }

/** A small boy walking right, a hundred tall without his cap. */
function boy({ coat, trousers, far, cap, capTint, trim, arm, shoes }: Boy): Piece[] {
  const head: Piece[] = [
    { cut: [CHILD], tint: SKIN, over: 2 },
    { cut: [pen("-10.8,22/ 1,24/ 1.8,19.6 -0.6,16.4 -1.8,10.4 -6,8.6 -9,14")], tint: "l5", over: 3 },
    { cut: [ring(-0.8, 12.4, 1.7, 2.3)], tint: SKIN_FAR, over: 4 },
    { cut: [pen("6.4,18.4/ 9.4,19.5 12.2,18.4/ 9.6,18.5")], tint: "l5", over: 3 },
    lid(9.6, 14.4),
    { cut: [cap], tint: capTint, over: 4 },
    { cut: [pen("-11.8,20/ 0.6,22.6 13.6,20.2/ 13.8,22.6/ 0.6,25.2 -11.8,22.6/")], tint: trim, over: 5 },
  ];
  return [
    { cut: [pen("31,13.5/ 36.5,10/ 34,5.6 37.4,1.6 36,0/ 30.6,0.8 27,7.4")], tint: shoes ? "l5" : SKIN_FAR },
    { cut: [pen("37,34/ 51,34/ 46.5,20 37.6,9/ 29.6,14/ 33.8,24")], tint: far },
    { cut: [pen("65,9.6/ 71.2,9.6/ 72,5.8 78,3.6 80,1.4 78.6,0/ 65,0/ 64.2,4.4")], tint: shoes ? "l5" : SKIN, over: 1 },
    { cut: [pen("50,34/ 65,33/ 69,20.6 72.4,8.4/ 63.4,7/ 59,18")], tint: trousers, over: 1 },
    { cut: [pen("44,65/ 48.5,63 54.6,64.6/ 59,60 61.2,52 62.4,44 66,34 69.6,26/ 53.6,23.4/ 52,37/ 51.2,23.2/ 33.2,26/ 36.6,37 38.6,48 38,57 40.8,62.4")],
      holes: [...times(3, (i) => ring(57 + i * 0.5, 57 - i * 4.6, 0.75)), ...times(5, (i) => leaf(36.6 + i * 2.8, 28.2 - i * 0.5, 2, 1.2, 0)), ...times(5, (i) => leaf(56 + i * 2.4, 26.4 + i * 0.42, 1.8, 1.1, 0))], tint: coat, over: 3 },
    ...place(head, 49, 62.4, 1.36),
    ...arm.map((p) => ({ ...p, over: (p.over ?? 0) + 6 })),
  ];
}

/** Iron tongs, closed end at 0,0, pointing up. */
export const TONGS: Piece[] = [
  { cut: [pen("-1.5,0 0,-2.4 1.5,0 2.3,16 3.3,38 2.5,52/ 1.2,52/ 1.7,38 0.7,16 0,5 -0.7,16 -1.7,38 -1.2,52/ -2.5,52/ -3.3,38 -2.3,16")], tint: "soak" },
  { cut: [ring(0, -3.8, 2.7)], holes: [ring(0, -3.8, 1.6)], tint: "soak" },
];
const turned = (pieces: Piece[], degrees: number, x: number, y: number): Piece[] =>
  pieces.map((p) => ({ ...p, cut: p.cut.map((l) => move(turn(l, degrees), x, y)), holes: p.holes?.map((l) => move(turn(l, degrees), x, y)) }));

const cuff = (points: string): Piece => ({ cut: [pen(points)], tint: ["l2", "l3", 0.5], over: 2, joint: "arm" });
const armDown = (coat: Tint): Piece[] => [
  { cut: [pen("40,41.4/ 45.2,40.6/ 46.4,37 45,32.8 42,31.4 40,33.8")], tint: SKIN, joint: "arm" },
  { cut: [pen("41.4,60.4 46,62.4 50.4,59.4 50.8,51 46.8,40/ 38.8,41.8/ 39,51")], tint: coat, over: 1, joint: "arm" },
  cuff("38.8,41.8/ 46.8,40/ 47.4,41.8/ 38.9,43.7/"),
];
/** The elbow bent and the hand held up in front. */
const armUp = (coat: Tint): Piece[] => [
  { cut: [pen("66.4,58.6/ 69.4,54.8/ 73.4,57.2 76.4,60.6 75.4,63.4 72.6,62.6 70.4,64 68.4,62.2")], tint: SKIN, joint: "arm" },
  { cut: [pen("42.6,60.6 47.4,62 50.4,59 53.4,53 58,52 68.4,61/ 71.4,55.4/ 60.6,46 53,43.6 47,45.4 42.6,53")], tint: coat, over: 1, joint: "arm" },
  cuff("68.4,61/ 71.4,55.4/ 70,54/ 66.8,59.6/"),
];

const ROUND_CAP = pen("-11.4,21/ -9.6,27.6 0,31.6 9.8,28.4 13.4,21.2/ 1,23.6");
const TALL_CAP = pen("-11.4,21/ -8.6,33.6/ 0.6,35.4 8.6,33.8/ 13.4,21.2/ 1,23.6");

/** Hamid: no shoes, and an old cap whose trim has gone black. */
export const hamid = (): Piece[] => boy({ coat: "sheet", trousers: "l2", far: ["l2", "l4", 0.2], cap: ROUND_CAP, capTint: "l1", trim: "l5", arm: armDown("sheet") });
/** Hamid with the tongs on his shoulder, held like a gun. */
export const hamidWithTongs = (): Piece[] => boy({
  coat: "sheet", trousers: "l2", far: ["l2", "l4", 0.2], cap: ROUND_CAP, capTint: "l1", trim: "l5",
  arm: [
    ...turned(TONGS, 42, 71, 43).map((p) => ({ ...p, joint: "arm" })),
    { cut: [pen("61.6,51.6/ 63.4,46.4/ 67.4,45.6 70.6,48.2 70,52.2 66.4,53.8")], tint: SKIN, over: 1, joint: "arm" },
    { cut: [pen("42.6,60.6 47.4,62 50.4,59 52.4,52.6 56,49.4 63.6,52.6/ 65.4,46/ 57,41.4 50,41 45.4,44.6 42.4,53")], tint: "sheet", over: 2, joint: "arm" },
    { ...cuff("63.6,52.6/ 65.4,46/ 63.6,45.2/ 61.8,51.8/"), over: 3 },
  ],
});

/** The clay water carrier, bent under his skin of water. */
export const WATER_CARRIER: Piece[] = [
  { cut: [box(-5, 0, 6, 1.6)], tint: "l4" },
  { cut: [pen("-3,1.6/ -1.6,8 -2.6,13 1,17.4 4.6,16 5,10 4,1.6/")], tint: "light" },
  { cut: [ring(5.2, 19, 2.5)], tint: ["l3", "l4", 0.4] },
  { cut: [pen("2.6,20.4/ 4,23.4 7.6,22.6 8,20.4/")], tint: "sheet", over: 1 },
  { cut: [pen("-6.6,10 -7.4,14.4 -3.6,18 1.6,18.6 3.6,16 0.6,11.6 -3.4,9")], tint: "l4", over: 1 },
];
export const mohsin = (): Piece[] => boy({
  coat: "l3", trousers: "l1", far: ["l1", "l4", 0.24], cap: TALL_CAP, capTint: "pen", trim: "l5", shoes: true,
  arm: [...WATER_CARRIER.map((p) => ({ ...p, joint: "arm", cut: p.cut.map((l) => move(l, 74, 63)) })), ...armUp("l3")],
});

const OLD_FACE = pen("3,-3/ 4.6,2.2 7,3.6 10,3 12.2,4.8 11.4,6.8 10.6,7.8 11.8,8.8 10.8,10 12.6,10.6 15.2,11.2 14.8,12.8 12,16.4 12.4,19.6 9.4,25 0,27 -7,20 -7,8 -5,-3/");
const oldHead = (x: number, y: number, by: number): Piece[] => place([
  { cut: [OLD_FACE], tint: SKIN, over: 1 },
  { cut: [pen("5.6,18.2/ 8.6,19.4 11.6,18.4/ 8.8,18.3")], tint: "soak", over: 2 },
  lid(9.2, 14.2),
  // Two lines beside the mouth and the eye are enough to make her old.
  { cut: [pen("7,10.4/ 6.2,7.6 6.8,5/ 7,7.6"), pen("4.6,15.4/ 3,14.6 1.8,15.2/ 3,13.8")], tint: "l4", over: 2 },
  { cut: [pen("1,26.4 8,25.6 11.4,21 6.6,22 1.4,17.6")], tint: "tone", over: 2 },
], x, y, by);

/** Ameena on the ground beside her fire, a hundred being a grown person standing. */
export const ameenaSitting = (): Piece[] => [
  { cut: [pen("16,0/ 74,0/ 77.4,4.6 74,11 62,16.6 44,20 24,16 13,8")], holes: [...times(11, (i) => ring(22 + i * 4.6, 2.6, 0.9)), ...times(11, (i) => leaf(21 + i * 4.6, 5, 2.6, 1.3, 90))], tint: "l4", over: 1 },
  ...oldHead(43.4, 44.6, 0.72),
  // The veil goes over the hair, round the shoulders and down the back.
  { cut: [pen("50.8,61.6/ 47,66.6 40.6,67.4 34,63.4 31.4,55 27,46 19.4,32 13.4,16 11,3/ 24,1 35,6 42,16 51,24 55.4,33 52.4,40.4 48,44.4 45,46.6/ 43.4,51 44.4,57.4")],
    holes: [...times(9, (i) => leaf(16.6 + i * 2.1, 6.4 + i * 4.1, 3, 1.5, 62)), ...times(4, (i) => ring(40.4 - i * 1.5, 47.6 + i * 4.2, 0.7))], tint: "sheet", over: 3 },
  { cut: [pen("70.4,33.6/ 72,30.4/ 77.4,29.6 81.6,30.4 81,32.4 76,33.4 73.2,35.4")], tint: SKIN, over: 4, joint: "arm" },
  { cut: [pen("45,39.4/ 51,41 57.6,35 71,35.4/ 72.4,29.4/ 58,25.4 49.6,27.4 43.6,33")], tint: "l3", over: 5, joint: "arm" },
  { cut: [pen("69.4,35.6/ 70.8,29/ 72.6,29.4/ 71.2,36/")], tint: "pen", over: 6, joint: "arm" },
];

/** Ameena on her feet, bent down with both arms out to the child. */
export const ameenaStanding = (): Piece[] => [
  { cut: [pen("34,2.6/ 40.6,2.6/ 45,1.8 47,0/ 34,0/"), pen("50,2.6/ 56,2.6/ 60.6,1.8 62.4,0/ 50,0/")], tint: SKIN },
  { cut: [pen("33,46/ 55,48/ 59,30 63.6,3/ 47,1 30,2.4/ 31,22")], holes: [...times(10, (i) => ring(33.2 + i * 3.1, 5.6 - Math.sin(i / 3) * 0.6, 0.8)), ...times(10, (i) => leaf(33.2 + i * 3.1, 8.2 - Math.sin(i / 3) * 0.6, 2.8, 1.3, 90))], tint: "l4", over: 1 },
  { cut: [pen("60,58/ 63,52.6/ 73,50 82,47.4/ 86.4,45.6 87.6,47.4 84,50 76,53.6 66,58.6")], tint: SKIN_FAR, over: 1 },
  ...oldHead(58.6, 66, 0.74),
  { cut: [pen("66.4,82.4/ 63.6,87.4 57.4,89 50.6,85.4 46.6,78 37.6,70.6 30,57 27,40 22.6,22 21,12/ 29,13 36,20 43,34 51,43 60,50 63.4,57.6 62,63.6 60.4,67.6/ 58.6,72 59.8,78.4")],
    holes: [...times(11, (i) => leaf(25.4 + i * 1.35 + (i > 6 ? (i - 6) * 1.2 : 0), 17 + i * 5, 3, 1.5, 78 - i * 2))], tint: "sheet", over: 3 },
  { cut: [pen("77.4,54.4/ 78,49.6/ 84,47.4 89.4,46.4 90,48.4 85.4,50.4 81.4,54.2")], tint: SKIN, over: 4, joint: "arm" },
  { cut: [pen("52,66.6 57.6,67.4 63.6,61.4 69,56.8 78.4,55.6/ 79.2,49/ 67,48.4 58,51.6 51,58.4")], tint: "l3", over: 5, joint: "arm" },
  { cut: [pen("76.8,56/ 77.6,48.8/ 79.6,49/ 78.8,56/")], tint: "pen", over: 6, joint: "arm" },
];

/** The ironmonger, seen above his counter and looking left. */
export const shopkeeper = (): Piece[] => mirrored([
  { cut: [pen("28,0/ 74,0/ 73.6,20 70,34 64,43 55,47.6 45,47.6 36,42 30,30")], holes: [...times(4, (i) => ring(63.4 + i * 1.4, 37.6 - i * 6, 0.9))], tint: "l3", over: 1 },
  { cut: [pen("38,45.6/ 47,49.6/ 56,48.4/ 60.6,42 60,28 57.4,0/ 49,0/ 51.6,24 50,38")], holes: times(8, (i) => ring(54.6 - i * 0.18, 5 + i * 4.8, 0.8)), tint: "l4", over: 2 },
  { cut: [pen("46,44/ 58.6,44.6/ 58.4,50.6 62.6,51.6 66,52.4 68.6,55.4 67.8,58 69,60 70.8,62.6 74.6,63.6 74.4,66 71.4,70 71,76 64,81 52,81 45.4,74 45,60 46.6,52")], tint: SKIN, over: 2 },
  { cut: [pen("50,66/ 54,64.6 58.6,60.4 63.6,59.8 69.4,61.4/ 68.6,57.6 71.8,54.4 71,48.4 64.6,43.6 56,45.4 50.4,52.6 48.6,60")], tint: ["l5", "l3", 0.16], over: 3 },
  { cut: [pen("62,60.6/ 67,62.4 71.4,60.4 75.4,62/ 73.4,58.4 68.4,58 64.4,58.4")], tint: "l5", over: 4 },
  { cut: [ring(51.6, 65.4, 2, 3)], tint: SKIN_FAR, over: 4 },
  { cut: [pen("62.6,71/ 66.6,72.8 71,71.2/ 66.8,71.4")], tint: "l5", over: 3 }, lid(67.4, 67.2),
  { cut: [pen("41.4,72/ 40,81 46.4,89.4 58,91.6 69,87.6 74.6,79.4 73.4,73.4/ 63,76.4 51,74.6")], tint: "pen", over: 4 },
  { cut: [pen("41.4,72/ 40.6,76.4 52,80.4 66,86.6 71.4,84.6 58,77.4"), pen("73.4,73.4/ 75,78.4 63,81.4 50,88 45.4,86.6 56,79.4")], tint: ["pen", "l5", 0.2], over: 5 },
  { cut: [pen("42.6,75 37,72 33.4,62.4 35.6,50/ 39.6,49/ 40.6,60 43.6,68")], tint: ["pen", "l5", 0.2], over: 3 },
  { cut: [pen("72.4,18.4/ 73.4,12.4/ 79.4,11.4 85.4,12.4 87.4,15.4 84,16.4 86,18.6 80.4,20.4")], tint: SKIN, over: 5, joint: "arm" },
  { cut: [pen("37.6,42.4 45.4,42.6 49.4,34 53.4,23.6 61,19.4 74,20/ 75,11/ 58,7.4 47.4,10.4 40,20.4 35.4,32.4")], tint: "l3", over: 4, joint: "arm" },
]);
