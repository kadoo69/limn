import { leaf, move, pen, place, ring, times, turn, type Loop, type Piece, type Tint } from "../cut";
import { CHILD, lid } from "./shared";

const SKIN: Tint = ["l3", "l4", 0.4];
const SKIN_FAR: Tint = ["l3", "l4", 0.6];
const arm = (pieces: Piece[], over: number): Piece[] => pieces.map((p) => ({ ...p, joint: "arm", over: (p.over ?? 0) + over }));

const miniHead = (): Piece[] => place([
  { cut: [CHILD], tint: SKIN, over: 2 },
  { cut: [pen("13,16.8/ 13.6,22 10,27 2,29.4 -7,27.6 -12,20.6 -11.6,11 -8,5.6/ -3.6,9 -1.4,14.6 3,19/ 9,20.2/")], tint: "l5", over: 3 },
  { cut: [ring(-0.8, 11.6, 1.7, 2.3)], tint: SKIN_FAR, over: 4 }, { cut: [ring(-0.6, 7.8, 1.3)], tint: "light", over: 5 },
  { cut: [pen("6.6,17/ 9.4,18 12,17/ 9.6,17.1")], tint: "l5", over: 3 }, lid(9.6, 13.6),
  // Her plait, and the ribbon at the end of it.
  { cut: [pen("-9.6,14/ -15,11 -17.4,4 -16,-4 -18.4,-11/ -13.4,-10 -11.8,-4 -12,3 -7.6,8/")], tint: "l5", over: 1 },
  { cut: [leaf(-16, -11, 8, 5, 205), leaf(-16, -11, 8, 5, 292)], tint: "pen", over: 2 },
], 49, 62.4, 1.36);

/** Mini at five, in a frock, running to look. */
export const mini = (): Piece[] => [
  { cut: [pen("38.6,30/ 44.6,30/ 41,13 36,6.6/ 31.6,9.4/ 36.6,17"), pen("31.4,9.6/ 36.4,6.2/ 35,2.6 37.4,0.6 35.4,-0.6/ 30,1.4 28,6")], tint: SKIN_FAR },
  { cut: [pen("55,30/ 61.6,30/ 66,16 67.8,7/ 62.6,6/ 59.4,16"), pen("62,8.4/ 68,9/ 69.6,4.8 75,3 76.4,1 75,0/ 62.6,0/ 61.4,3.6")], tint: SKIN, over: 1 },
  { cut: [pen("44,65/ 49,63.4 55,64.8/ 58.4,59 58,52/ 63,42 71,28/ 64,25 56,26.4 47,24.6 38,26.6 30,25/ 37,39 42,51/ 41,58")],
    holes: [...times(7, (i) => leaf(35.6 + i * 5, 31.4 - Math.abs(i - 3) * 0.24, 3, 1.8, 90)), ...times(3, (i) => ring(56 + i * 0.4, 60 - i * 3.6, 0.7))], tint: "l1", over: 3 },
  { cut: [pen("42,52.6/ 58.2,52.4/ 58.4,49.4/ 41.4,49.4/")], tint: "pen", over: 4 },
  ...miniHead(),
  ...arm([
    { cut: [pen("45,57.4/ 49,54/ 56,51.6 63,54 70,58.6 73.4,61.6 71.6,64 67.6,62.6 61,59 55,58")], tint: SKIN },
    { cut: [pen("41.2,61 45.6,64.6 50.6,62.6 54.4,58.4/ 52.6,50.6/ 46,50.4 40.6,54")], tint: "l1", over: 1 },
  ], 7),
];

/** Mini on her wedding day, veiled, looking down. */
export const bride = (): Piece[] => [
  { cut: [pen("36,0/ 68,0/ 65,18 60,36 57,50/ 43,50/ 39,34 36.4,16")], holes: [...times(7, (i) => ring(39 + i * 4.4, 3, 0.9)), ...times(7, (i) => leaf(39 + i * 4.4, 6, 3.4, 1.8, 90))], tint: "pen" },
  { cut: [pen("49,50/ 56,50/ 61,30 66.6,4/ 60,4/ 53,28")], holes: times(7, (i) => leaf(53 + i * 1.5, 44 - i * 5.8, 3, 1.7, 90)), tint: "light", over: 1 },
  ...place([
    { cut: [CHILD], tint: SKIN, over: 2 },
    { cut: [pen("13,21/ 12,25 4,27.6 -4,24 -4,10/ -0.6,15 4.6,21.4/")], tint: "l5", over: 3 },
    { cut: [pen("6.6,17/ 9.4,18 12,17/ 9.6,17.1")], tint: "l5", over: 3 }, lid(9.4, 13.2),
    // Sandal paste, in dots along the brow.
    { cut: times(5, (i) => ring(5.6 + i * 1.8, 19.4 - i * 0.16, 0.6, 0.6, 8)), tint: "sheet", over: 5 },
    { cut: [ring(13.4, 7.4, 1.1)], holes: [ring(13.4, 7.4, 0.6)], tint: "glow", over: 4 },
  ], 50, 56, 1.12),
  { cut: [pen("66,78/ 63.6,85 57,89.4 48,88 40.6,81 37,70 34,56 30,40 27.4,22/ 34,24 40,33 46,42/ 52,46 58,52.4 58.4,56.6/ 53,58 50,64 53,72 60,77.6")],
    holes: [...times(10, (i) => leaf(31 + i * 1.3, 27 + i * 5.4, 3, 1.7, 76)), ...times(5, (i) => ring(60 - i * 3, 82.6 - Math.abs(i - 1) * 0.6, 0.6, 0.6, 8))], tint: "pen", over: 6 },
  { cut: [pen("66,78/ 63.6,85 57,89.4/ 56,87.4/ 61.6,83.4 63.6,77.6/")], tint: "glow", over: 7 },
  ...arm([
    { cut: [pen("60,47.4/ 62,43.6/ 66.4,44.4 69.6,47.4 68,49.4 64.6,49.6")], tint: SKIN },
    { cut: [pen("44,55.6 50,56.4 54.4,50.6 61.4,49/ 62.4,42.6/ 54,41.4 46.4,44.6")], tint: ["pen", "l5", 0.14], over: 1 },
    { cut: [pen("59.6,49.6/ 60.6,42.6/ 62.6,42.8/ 61.6,49.6/")], tint: "glow", over: 2 },
  ], 8),
];

/** Rahmun: tall turban, loose clothes, and a beard that has seen the road. */
function rahmun(old: boolean, hand: Piece[]): Piece[] {
  const cloth: Tint = old ? ["l2", "l3", 0.7] : ["l2", "l3", 0.4];
  const beard: Tint = old ? ["l1", "l4", 0.34] : ["l5", "l4", 0.3];
  return [
    { cut: [pen("38,14/ 49,14/ 48,5/ 39,5/"), pen("56,14/ 66,14/ 66,5/ 57,5/")], tint: "l2" },
    { cut: [pen("38,5.6/ 48.4,5.6/ 53,3 53.6,0/ 37.4,0/"), pen("56.6,5.6/ 66,5.6/ 72.4,3 73,0/ 56,0/")], tint: "l5", over: 1 },
    { cut: [pen("42,65/ 58,65/ 65,58 68.6,46 70,30 73,11/ 62,9 52,11.4 42,9 31,11.4/ 33.6,32 35,48 37,59")], tint: cloth, over: 1 },
    { cut: [pen("40,64/ 48.6,65.6/ 47.4,52 45,38 41,24/ 35,25.6/ 35.4,44"), pen("55.6,65.6/ 60,63.4/ 66.4,50 67,36 68,23/ 60.4,22.4/ 59.6,38 58,52")], holes: times(6, (i) => ring(38.6 + i * 1.1, 29 + i * 5.6, 0.7)), tint: "l4", over: 2 },
    ...place([
      { cut: [pen("-6,-4/ 5,-4/ 6.6,3 10.4,3.4 13.6,5 13,8 12,9.4 13.4,10.6 17.8,11.4 18.4,13.4 14.4,16 13.4,20 13,25/ -8,25/ -10,14 -8,5")], tint: SKIN, over: 2 },
      { cut: [pen("-5.4,14/ -2,13 2.6,8.8 8.6,8.4 14,9.6/ 13.2,7 16,3.4 15.4,-3 10,-9 2.4,-9.6 -4,-4 -6.6,4")], tint: beard, over: 3 },
      { cut: [pen("7,9.4/ 11.4,11 15.4,10/ 14.6,7.8 9.6,7.2")], tint: beard, over: 4 },
      { cut: [ring(-3.4, 13.4, 2, 2.9)], tint: SKIN_FAR, over: 4 },
      { cut: [pen("6,18.8/ 9.8,20.4 13.8,18.9/ 9.8,18.9")], tint: beard, over: 4 }, { ...lid(10.2, 15.2, 1.05), over: 5 },
      { cut: [pen("-12,20/ -14.6,28 -11,36 -2,40.6 9,38.6 15.4,31 14.6,22/ 4,23.6 -4,20.4")], tint: "sheet", over: 4 },
      { cut: [pen("-13.6,24/ -6,26 6,32 14.4,32.4/ 15.6,29 6,27 -4,21.6 -12,20/"), pen("-11.4,35/ -4,33 6,37.6 8.6,38.8/ 3,40.4 -4,39.8"), pen("14.6,22/ 8,25 -2,30.6 -13.4,31/ -14.2,28.4 -4,26.6 6,22.6/")], tint: "l2", over: 5 },
      { cut: [pen("-10.6,23/ -15,17 -17.4,6 -15.6,-5/ -11.4,-5.6/ -11.4,6 -8,16/")], tint: "l2", over: 3 },
    ], 48, 62, 0.98),
    ...arm(hand, 8),
  ];
}
const grapes = (x: number, y: number, by: number): Piece[] => place([
  { cut: [...times(4, (r) => times(4 - r, (i) => ring(-4.8 + i * 3.2 + r * 1.6, 4 - r * 3, 1.9, 1.9, 8))).flat()], tint: "pen" },
  { cut: [leaf(0, 5, 7, 5, 150), leaf(0, 5, 6, 4.4, 36)], tint: "l3", over: 1 },
], x, y, by);

/** With his bag on his back and a hand held out with fruit. */
export const rahmunWithBag = (): Piece[] => [
  { cut: [pen("38,64/ 30,66 20,60 13,47 13,34 21,26 32,25 39,33/ 40,50")], tint: ["l3", "l4", 0.24], over: -1 },
  { cut: [pen("16,52/ 25,55 35,54/ 35,51.6/ 25,52.4 15.4,48.6/"), pen("14,38/ 24,37 37,39.4/ 37,37/ 25,34.6 14.4,35/")], tint: "l4", over: 0 },
  { cut: [pen("40,61/ 44,64/ 60,45 66,36/ 63,34.4/ 56,43")], tint: "l4", over: 4 },
  ...rahmun(false, [
    ...grapes(79, 38, 0.8),
    { cut: [pen("70,44.6/ 73,40/ 78,40.6 83,42.6 83.4,45 78.6,46.4 73,48")], tint: SKIN, over: 1 },
    { cut: [pen("37,57 43,62 49,58 53,48 58,43.6 69.6,48.6/ 73.6,40/ 60,31.6 52,32 44,38 38.6,47")], tint: ["l2", "l3", 0.56], over: 2 },
    { cut: [pen("68.4,48.8/ 72.6,39.2/ 75,40.4/ 70.8,49.6/")], tint: "pen", over: 3 },
  ]),
];
/** A child's hand in ink, on a small piece of paper. */
export const handprint = (x: number, y: number, by: number): Piece[] => {
  const finger = (fx: number, fy: number, long: number, tilt: number): Loop => move(turn(pen(`-1.05,0/ 1.05,0/ 1.3,${long * 0.6} 0.7,${long} -0.7,${long} -1.3,${long * 0.6}`), tilt), fx, fy);
  return place([
    { cut: [pen("-9,-9/ 8,-10/ 9.4,11.4/ -8,12/")], tint: "sheet" },
    { cut: [pen("-3.6,-6.4 0.6,-7.6 4,-5 4,0 0,1.4 -4,0"), finger(-3, 0.6, 7, 12), finger(-0.9, 1.4, 8, 3), finger(1.4, 1.2, 7.4, -6), finger(3.4, 0, 6, -16), finger(-3.2, -4, 5.6, 58)], tint: "l5", over: 1 },
  ], x, y, by);
};
const reach = (holding: Piece[]): Piece[] => [
  ...holding,
  { cut: [pen("70,48.6/ 73.4,44/ 78.4,44.4 82,47 81,50 76.4,51.4 72.4,52")], tint: SKIN, over: 2 },
  { cut: [pen("37,57 43,62 49,58 53,50 58,46.6 69.6,52.6/ 73.6,44/ 60,34.6 52,34 44,39 38.6,47")], tint: ["l2", "l3", 0.86], over: 3 },
];
/** Years later, with no bag, and a few grapes in paper. */
export const rahmunBack = (): Piece[] => rahmun(true, reach([
  { cut: [pen("76,51/ 90,51/ 87,58 88.6,63/ 83,61 77.4,63/ 78.6,58")], tint: "sheet" }, ...grapes(83, 63, 0.7).map((p) => ({ ...p, over: -1 })),
]));
/** Holding out the paper he has carried all this time. */
export const rahmunWithHand = (): Piece[] => rahmun(true, reach(handprint(87, 55, 1.3)));
/** Home again, his arms out. */
export const rahmunHome = (): Piece[] => rahmun(true, reach([]));

/** His daughter, grown. */
export const parbati = (): Piece[] => [
  { cut: [pen("40,6/ 47,6/ 50,2 50,0/ 39,0/"), pen("54,6/ 61,6/ 65,2 65,0/ 53,0/")], tint: SKIN },
  { cut: [pen("42,60/ 57,60/ 59,48 65,30 70,5/ 60,3.4 50,5.4 41,3.4 32,5/ 36,28 41,46")], holes: times(8, (i) => leaf(35 + i * 4.4, 9, 4, 2, 90)), tint: "light", over: 1 },
  ...place([
    { cut: [CHILD], tint: SKIN, over: 2 }, { cut: [pen("13,18/ 12.4,24 4,28 -5,24 -5,10/ -1,15 5,20.4/")], tint: "l5", over: 3 },
    { cut: [pen("6.6,17/ 9.4,18 12,17/ 9.6,17.1")], tint: "l5", over: 3 }, lid(9.4, 13.6),
    { cut: [pen("12,25/ 6,31 -4,30.4 -12,24 -14.6,12 -19,-4 -25,-22/ -14,-19 -4,-10 4,-5/ -1,0 -3,8 -1,17 5,23/")], holes: times(7, (i) => leaf(-20 + i * 1.5, -14 + i * 5, 3, 1.6, 72)), tint: "l1", over: 5 },
  ], 49, 61, 1.14),
  ...arm([
    { cut: [pen("66,53/ 69,48.6/ 75,50 80,53.4 79,55.8 73,55.4 69,57")], tint: SKIN },
    { cut: [pen("42,57 47,59.6 53,54 58,51.4 66,57/ 70,48/ 59,42 51,42.6 43.6,49")], tint: ["light", "l5", 0.16], over: 1 },
  ], 7),
];

/** Her father at his writing, in his own chair. */
export const father = (): Piece[] => [
  { cut: [pen("30,0/ 72,0/ 70,20 65,38 57,46.6 50,49.4/ 42,49/ 33,42 28.6,28")], tint: "sheet" },
  { cut: [pen("56,47/ 62,42 68,28 71,8/ 66,8/ 62,26 55,40 45,48.6/ 50,49.6/")], tint: "l3", over: 1 },
  ...place([
    { cut: [pen("-5,-4/ 5,-4/ 6.4,1.4 10,1.6 13,3.4 12.4,6 13.6,7.4 12.8,9 14,10.2 17.6,11 18,13 14.4,15.4 13.8,20 11,26 2,28 -8,25 -10,14 -7.6,5")], tint: SKIN, over: 2 },
    { cut: [pen("13.6,20/ 12.6,27 5,31 -5,29.4 -12,22 -11,11 -7,6.6/ -4,10 -4,16 1,20.6 7,22/")], tint: "l5", over: 3 },
    { cut: [ring(-2.4, 12.6, 2, 2.8)], tint: SKIN_FAR, over: 4 },
    { cut: [pen("8,8.6/ 11,9.8 14.6,8.8/ 13.8,7 9.8,6.8")], tint: "l5", over: 4 },
    { cut: [pen("6.4,19/ 9.6,20 13,19/ 9.8,19")], tint: "l5", over: 4 }, lid(9.8, 14.4),
    { cut: [ring(10.4, 14.2, 3.7)], holes: [ring(10.4, 14.2, 3)], tint: "l4", over: 5 }, { cut: [pen("-2,14.6/ 6.8,14.8/ 6.8,14/ -2,13.8/")], tint: "l4", over: 5 },
  ], 46, 52, 1.1),
  ...arm([
    { cut: [pen("72,33/ 86,47/ 87,46/ 74,31.6/")], tint: "pen" },
    { cut: [pen("66,33.4/ 68.4,28.4/ 73,28.6 77.4,31 77,33.6 72,35.6")], tint: SKIN, over: 1 },
    { cut: [pen("33,42 40,46.6 46,43 50,33 55,30.4 66,34.6/ 69,27.4/ 57,20.4 48,20.4 40,25.6 34.6,33")], tint: ["l1", "l2", 0.4], over: 2 },
  ], 7),
];
