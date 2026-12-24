import { arch, bird, box, disc, house, man, smoke, tree } from "./shapes";
import { field, put, s, sheet, type Shape, type Sheet } from "./sheets";

/*
 * Every part after the first has something in its place that was not there before, taken from the words of that part.
 * One stands on the left page while it is read. The other waits in the evening that opens under its last line.
 * All are drawn around their own foot, at 0 0.
 */

const flame = (x: number, y: number, k = 1) => put([s("red", "M0 -18C8 -10 8 0 0 2C-8 0 -8 -10 0 -18Z")], x, y, k)[0].d;
const star = (x: number, y: number, r: number) => `M${x} ${y - r}Q${x + r * 0.14} ${y - r * 0.14} ${x + r} ${y}Q${x + r * 0.14} ${y + r * 0.14} ${x} ${y + r}Q${x - r * 0.14} ${y + r * 0.14} ${x - r} ${y}Q${x - r * 0.14} ${y - r * 0.14} ${x} ${y - r}Z`;
const spokes = (x: number, y: number, r: number, many: number) => Array.from({ length: many }, (_, i) => { const a = (i / many) * Math.PI; const [c, d] = [Math.cos(a) * r, Math.sin(a) * r]; return `M${(x - c).toFixed(1)} ${(y - d).toFixed(1)}L${(x + c).toFixed(1)} ${(y + d).toFixed(1)}`; }).join("");
const gear = (x: number, y: number, r: number, teeth: number) => {
  const p = (d: number, a: number) => `${(x + d * Math.cos(a)).toFixed(1)} ${(y + d * Math.sin(a)).toFixed(1)}`;
  const step = (Math.PI * 2) / teeth;
  return `M${Array.from({ length: teeth }, (_, i) => [p(r, i * step), p(r * 1.16, (i + 0.12) * step), p(r * 1.16, (i + 0.42) * step), p(r, (i + 0.54) * step)].join("L")).join("L")}Z${disc(x, y, r * 0.52)}`;
};
const home = (x: number, w: number, ink: "umber" | "rust" | "clay" = "umber") => { const h = house(x - w / 2, 0, w); return [s(ink, h.walls + h.roof), s("lamp", h.window)]; };

const train = [
  s("cream", smoke(-23, -46, 0.86)), s("umber", box(-30, -27, 46, 18) + box(12, -40, 22, 31) + box(-27, -40, 8, 14) + "M-30 -9L-42 0H-28Z" + box(8, -43, 30, 4)),
  s("rust", [42, 84, 126].map((x) => box(x, -30, 38, 22)).join("")), s("lamp", box(17, -34, 11, 10) + [42, 84, 126].flatMap((x) => [5, 16, 27].map((at) => box(x + at, -25, 7, 8))).join("")),
  s("dark", [-20, -4, 22, 50, 72, 92, 114, 134, 156].map((x) => disc(x, -6, 6)).join("") + box(-74, 0, 300, 3)),
];
const church = [s("rust", box(12, -38, 54, 38) + "M8 -38L20 -58H58L70 -38Z"), s("umber", box(-15, -74, 30, 74) + "M-20 -74L0 -112L20 -74Z" + box(-1.3, -126, 2.6, 16) + box(-5, -121, 10, 2.6)), s("lamp", arch(-9, -66, 18, 26) + [22, 38, 54].map((x) => arch(x - 4, -28, 8, 18)).join("")), s("red", "M-5.5 -45C-5 -58 5 -58 5.5 -45L8 -41H-8Z" + disc(0, -40, 2.2))];
const ship = [s("dark", "M-46 -16H48L36 0H-32Z"), s("umber", box(-3, -92, 3.4, 78) + box(-34, -20, 70, 4)), s("cream", "M4 -86C30 -70 34 -44 32 -24H4Z"), s("red", "M-6 -78C-28 -64 -36 -42 -36 -24H-6Z")];
const scales = [s("umber", box(-2.4, -98, 4.8, 98) + "M-22 0C-20 -8 20 -8 22 0Z" + disc(0, -100, 5) + "M-46 -84L46 -96L47 -92L-45 -80Z"), s("umber", "M-45 -82L-59 -46M-45 -82L-31 -46M46 -94L32 -58M46 -94L60 -58", { line: 1.4 }), s("rust", "M-63 -46H-27C-31 -33 -59 -33 -63 -46ZM28 -58H64C60 -45 32 -45 28 -58Z"), s("red", disc(-45, -52, 7))];
const temple = [s("cream", box(-52, -8, 104, 8) + box(-46, -14, 92, 7) + "M-50 -64L0 -92L50 -64Z" + box(-46, -64, 92, 7) + [-38, -19, 0, 19, 38].map((x) => box(x - 4, -58, 8, 46)).join("")), s("red", flame(0, -18, 0.8))];
const engine = [s("umber", box(-46, -58, 34, 58) + "M-50 -58L-29 -76L-8 -58Z" + "M-40 -80L58 -66L57 -59L-41 -73Z" + "M4 0L11 -70H17L24 0Z" + box(50, -64, 4, 50)), s("dark", disc(46, -20, 20), { line: 4 }), s("dark", spokes(46, -20, 20, 3), { line: 2.4 }), s("lamp", arch(-37, -26, 16, 26)), s("red", flame(-29, -3, 0.72)), s("cream", smoke(-28, -90, 0.6))];
const factory = [s("cream", smoke(-34, -104, 0.7) + smoke(16, -92, 0.66)), s("umber", box(-54, -40, 108, 40) + "M-54 -40V-54L-32 -40V-54L-10 -40V-54L12 -40V-54L34 -40V-54L54 -40Z" + box(-39, -100, 11, 60) + box(11, -88, 11, 48)), s("lamp", [-44, -26, -8, 10, 28].map((x) => box(x, -28, 11, 15)).join(""))];
const machine = [s("umber", gear(-30, -38, 32, 14), { holes: true }), s("rust", gear(26, -58, 24, 11), { holes: true }), s("red", gear(20, -16, 14, 8), { holes: true })];
const flywheel = [s("umber", disc(0, -46, 42), { line: 8 }), s("umber", spokes(0, -46, 40, 4), { line: 4 }), s("red", disc(0, -46, 8)), s("rust", "M-24 0L-6 -46H6L24 0Z")];
const mill = [s("rust", "M-17 0L-11 -62H11L17 0Z" + "M-13 -62C-11 -76 11 -76 13 -62Z"), s("cream", [0.5, 2.07, 3.64, 5.21].map((a) => { const [c, d] = [Math.cos(a), Math.sin(a)]; const at = (l: number, w: number) => `${(l * c - w * d).toFixed(1)} ${(l * d + w * c - 62).toFixed(1)}`; return `M${at(5, 0)}L${at(46, 0)}L${at(46, 10)}L${at(12, 9)}Z`; }).join("")), s("red", disc(0, -62, 3.4)), s("lamp", arch(-4, -20, 8, 20))];
const balloon = [s("red", "M0 -112C34 -112 38 -76 10 -52H-10C-38 -76 -34 -112 0 -112Z"), s("cream", "M-7 -52C-22 -78 -18 -106 0 -112C18 -106 22 -78 7 -52Z"), s("umber", "M-9 -52L-6 -36M9 -52L6 -36", { line: 1.2 }), s("umber", box(-7, -36, 14, 10))];
const grindstone = [s("umber", "M-26 0L-8 -36H-2L-18 0ZM26 0L8 -36H2L18 0Z"), s("clay", disc(0, -40, 27)), s("umber", disc(0, -40, 5) + "M24 -66L74 -88L76 -83L27 -60Z"), s("red", "M15 -68C22 -76 32 -80 40 -78L46 -64C36 -62 28 -58 23 -50Z")];
const peaks = [s("straw", "M-110 0L-48 -96L-18 -52L16 -118L88 0Z"), s("cream", "M-48 -96L-64 -71L-52 -76L-42 -68L-32 -73ZM16 -118L-3 -82L8 -88L20 -78L36 -86Z"), ...put(home(0, 24, "rust"), 44, 2)];
const bridge = [s("clay", `${box(-92, -52, 184, 52)}${[-78, -34, 10, 54].map((x) => arch(x, -40, 30, 41)).join("")}`, { holes: true }), s("cream", "M-96 0C-40 -8 40 -8 96 0L104 8H-104Z")];
const huts = [s("rust", "M-64 0L-40 -44L-16 0ZM22 0L48 -52L74 0Z"), s("dark", "M-46 0L-40 -18L-34 0ZM42 0L48 -21L54 0Z"), s("umber", "M-4 -4C14 -18 14 -46 -4 -60", { line: 2.6 }), s("umber", "M-4 -4V-60M-20 -32H16", { line: 1.2 }), s("red", "M14 -36L25 -32L14 -28Z")];
const reader = (tall: number) => [s("rust", tree(0, 0, tall)), s("dark", man(18, 0, 0.56)), s("cream", "M20 -25L29 -21L38 -25V-16L29 -12L20 -16Z")];
const chest = [s("umber", box(-34, -28, 68, 28) + "M-34 -30C-34 -50 34 -50 34 -30Z"), s("rust", box(-24, -46, 5, 46) + box(19, -46, 5, 46)), s("red", box(-5, -34, 10, 12)), s("cream", [0, 1, 2, 3].map((i) => box(44, -5 - i * 6, 20, 4.6)).join("") + [0, 1].map((i) => box(68, -5 - i * 6, 20, 4.6)).join(""))];
const candle = [s("umber", "M-16 -4H16C14 2 -14 2 -16 -4Z" + box(-1, -40, 2, 6)), s("cream", box(-5, -36, 10, 32)), s("red", flame(0, -40, 0.9))];
const books = [s("rust", box(-30, -9, 58, 9)), s("umber", box(-25, -18, 48, 9)), s("clay", box(-28, -26, 52, 8)), s("cream", box(24, -7.4, 4, 6) + box(19, -16.4, 4, 6) + box(20, -24.6, 4, 5.4)), s("red", "M-20 -26L-13 -58L-4 -56L-11 -26Z")];
const walkers = (many: number, torches: boolean) => [
  s("umber", Array.from({ length: many }, (_, i) => man((i - many / 2) * 35, i % 2, 0.8 + (i % 3) * 0.06)).join("")),
  s("dark", Array.from({ length: many }, (_, i) => `M${(i - many / 2) * 35 + 13} 1L${(i - many / 2) * 35 + 16} ${torches ? -62 : -44}h2.400L${(i - many / 2) * 35 + 15.6} 1Z`).join("")),
  ...(torches ? [s("red", Array.from({ length: many }, (_, i) => flame((i - many / 2) * 35 + 17, -62, 0.86)).join(""))] : []),
];
const diya = (x: number, y: number) => put([s("cream", "M-8 -5H9C7 2 -6 2 -8 -5Z"), s("red", flame(4, -6, 0.5))], x, y);
const arrows = [s("umber", [[-60, -40], [-22, -58], [16, -64], [54, -54]].map(([x, y]) => `M${x} ${y}l30 -7l0.500 2.200l-30 7Z`).join("")), s("red", [[-60, -40], [-22, -58], [16, -64], [54, -54]].map(([x, y]) => `M${x + 29} ${y - 11}l11 1.500l-9 7Z`).join(""))];
const flock = (many: number) => [s("red", Array.from({ length: many }, (_, i) => bird((i - many / 2) * 38, -40 - ((i * 37) % 46), 0.74 + (i % 3) * 0.14)).join(""))];

/** left: on the left page, in the field of the thing in the middle. under: how low it stands in the evening, how large, how near. */
interface Find { left?: Sheet; evening: Shape[]; foot: number; k?: number; near?: number }

const FINDS: Record<string, Find[]> = {
  "william-james-habit": [
    // A latch-key taken out at a friend's door. The great fly-wheel of society. The ball of string let fall as it is being wound.
    { left: field(0.34, ...put(home(0, 52, "rust"), 284, 196)), evening: [...put(home(0, 60), -70, 4), ...home(0, 78, "rust"), ...put(home(0, 50), 74, 5)], foot: 214, near: 0.34 },
    { left: field(0.34, ...put(home(0, 46, "umber"), 70, 200)), evening: flywheel, foot: 220, k: 1.2, near: 0.36 },
    { left: field(0.62, s("red", "M150 292C180 306 214 296 238 303", { line: 2 }), s("red", disc(246, 295, 11))), evening: [s("red", "M-260 4C-190 -16 -150 14 -90 -4C-60 -12 -40 -2 -14 -4", { line: 2.4 }), s("red", disc(4, -20, 20)), s("clay", "M-12 -26C-2 -12 12 -8 22 -14M-8 -34C4 -20 14 -18 23 -24M-14 -16C-6 -6 4 -2 12 -4", { line: 1.8 })], foot: 216, near: 0.4 },
  ],
  "adam-smith-division-of-labour": [
    // The smith's fire and the fire engine a boy once minded. Bows, arrows and huts. The ships that make a market wide.
    { left: field(0.5, s("umber", box(136, 304, 72, 70) + "M130 304L148 290H196L214 304Z"), s("lamp", arch(150, 318, 44, 56)), s("red", flame(164, 372, 1.4) + flame(181, 372, 1.8))), evening: engine, foot: 224, k: 1.25, near: 0.4 },
    { left: field(0.3, s("umber", [70, 172, 274].map((x) => `M${x - 26} 176C${x - 14} 146 ${x + 14} 146 ${x + 26} 176`).join(""), { line: 3 }), s("red", [70, 172, 274].map((x) => `M${x} 140L${x + 5} 150H${x + 1.2}V186H${x - 1.2}V150H${x - 5}Z`).join(""))), evening: huts, foot: 224, k: 1.3, near: 0.4 },
    { left: field(0.16, ...put(ship, 84, 160, 1.1), ...put(ship, 262, 160, 0.9)), evening: [...put(ship, -118, 0, 0.8), ...ship, ...put(ship, 122, 0, 0.66), s("clay", "M-900 -3Q-600 3 -300 -3T300 -3T900 -3V400H-900Z"), s("cream", [-250, -170, -60, 40, 90, 190, 270].map((x, i) => `M${x} ${5 + (i % 3) * 4}q17 -2.400 34 0q-17 2.400 -34 0Z`).join(""))], foot: 208, k: 1.3, near: 0.4 },
  ],
  "premchand-sahitya-ka-uddeshya": [
    // What is written wakes something in the one who reads. The writer pleads in the court of society. Then the fire goes from hand to hand.
    { left: field(0.5, s("dark", box(298, 246, 3, 40)), s("red", flame(299.5, 246, 1.3))), evening: reader(116), foot: 214, k: 1.1, near: 0.34 },
    { left: field(0.5, s("dark", [38, 92, 300].map((x) => box(x, 244, 3, 42)).join("")), s("red", [38, 92, 300].map((x) => flame(x + 1.5, 244, 1.2)).join(""))), evening: scales, foot: 226, k: 1.45, near: 0.22 },
    { left: field(0.5, s("dark", [24, 62, 100, 262, 296, 326].map((x) => box(x, 242, 3, 44)).join("")), s("red", [24, 62, 100, 262, 296, 326].map((x) => flame(x + 1.5, 242, 1.2)).join(""))), evening: walkers(8, true), foot: 236, k: 1.4, near: 0.22 },
  ],
  "seneca-shortness-of-life": [
    // Money is guarded better than time. The path that leads up to what does not pass away.
    { left: field(0.6, s("cream", [0, 1, 2, 3, 4].map((i) => box(248, 272 - i * 6, 24, 4.6)).join("") + [0, 1, 2].map((i) => box(276, 272 - i * 6, 24, 4.6)).join("") + box(304, 272, 24, 4.6))), evening: chest, foot: 226, k: 1.3, near: 0.5 },
    { left: field(0.05, s("cream", star(60, 60, 9) + star(296, 44, 11) + star(272, 88, 6) + star(100, 98, 5))), evening: [s("cream", "M-6 0C-30 14 30 26 -10 44H34C60 26 6 14 14 0Z"), ...temple], foot: 192, k: 1.1, near: 0.3 },
  ],
  "emerson-self-reliance": [
    // Opinions put on and off as the wind blows and a newspaper directs. A star in the sky, and the wheel of Chance.
    { left: field(0.4, s("cream", "M44 118L74 108L82 134L52 144ZM262 78L296 86L289 114L255 106ZM286 168L312 158L321 182L295 192Z"), s("rust", "M52 121L72 114M55 129L75 122M58 137L70 133M267 86L290 91M265 94L288 99M263 102L278 105M293 171L311 164M296 179L314 172", { line: 1.8 })), evening: [[-150, -30, 0.9], [-92, -74, 1.2], [-20, -46, 1], [44, -88, 1.3], [118, -60, 0.9]].flatMap(([x, y, k]) => put([s("cream", "M-20 -12L16 -22L24 8L-12 18Z"), s("rust", "M-11 -6L13 -13M-8 2L16 -5M-6 10L8 6", { line: 1.8 })], x, y, k)), foot: 206, near: 0.36 },
    { left: field(0.05, s("cream", star(66, 62, 14) + star(292, 90, 7) + star(256, 46, 6) + star(112, 40, 5))), evening: [s("umber", disc(0, -44, 42), { line: 6 }), s("umber", spokes(0, -44, 42, 5), { line: 3 }), s("red", disc(0, -44, 7)), s("dark", [0, 1, 2, 3, 4, 5].map((i) => disc(48 + i * 11, -6 + (i % 2), 5)).join(""), { line: 2.6 })], foot: 212, k: 1.1, near: 0.4 },
  ],
  "tagore-nationalism": [
    // Household lamps, and the machine. Then what the machine is hungry for.
    { left: field(0.6, ...[[112, 306], [150, 322], [206, 314], [238, 330]].flatMap(([x, y]) => diya(x, y))), evening: machine, foot: 228, k: 1.45, near: 0.6 },
    { left: field(0.05, s("cream", star(76, 60, 9) + star(120, 34, 6) + star(286, 56, 11) + star(250, 96, 5))), evening: factory, foot: 200, k: 1.3, near: 0.3 },
  ],
  "thoreau-walden": [
    // The railroad and the magnetic telegraph from Maine to Texas. A few pulls at the parish bell-rope.
    { left: field(0.32, s("umber", [18, 128, 330].map((x) => box(x, 104, 3, 82) + box(x - 10, 112, 23, 3) + box(x - 7, 121, 17, 3)).join("")), s("umber", "M-80 116Q-30 128 12 112Q72 130 122 112Q230 134 324 112Q380 128 430 112M-80 126Q-30 138 14 121Q72 139 124 121Q230 143 326 121Q380 137 430 121", { line: 1 })), evening: train, foot: 190, k: 1.1, near: 0.34 },
    { left: field(0.34, s("cream", smoke(298, 98, 0.86)), s("red", box(281, 152, 12, 30))), evening: church, foot: 190, near: 0.34 },
  ],
  "wollstonecraft-rights-of-woman": [
    // Books that say how a woman should be taught, and the fire of her own mind. Then the cage left behind.
    { left: field(0.62, ...put(books, 88, 218, 0.9)), evening: [...books, ...put(candle, 58, 0)], foot: 206, k: 1.15, near: 0.5 },
    { left: field(0.4, s("rust", bird(66, 92, 0.6) + bird(100, 74, 0.5) + bird(238, 60, 0.6))), evening: flock(8), foot: 196, k: 1, near: 0.4 },
  ],
  "mill-on-liberty": [
    // Truth hangs on a balance struck between two sides. Then two who speak, and what neither could see alone.
    { left: field(0.5, s("umber", box(66, 150, 3, 130)), s("cream", "M69 152C90 142 102 162 124 152V184C102 194 90 174 69 184Z")), evening: scales, foot: 226, k: 1.4, near: 0.36 },
    { left: field(0.5, s("umber", box(248, 150, 3, 130)), s("red", "M251 152C272 142 284 162 306 152V184C284 194 272 174 251 184Z")), evening: [s("umber", box(-70, -90, 3.4, 90) + box(66, -90, 3.4, 90)), s("red", "M-66 -88C-46 -98 -34 -78 -12 -88V-56C-34 -46 -46 -66 -66 -56Z"), s("cream", "M66 -88C46 -98 34 -78 12 -88V-56C34 -46 46 -66 66 -56Z")], foot: 226, k: 1.2, near: 0.36 },
  ],
  "marcus-aurelius-meditations": [
    // What belongs to the body is a stream. Then the houses people look for by the sea and in the mountains, and the fountain within.
    { left: field(0.62, s("cream", "M166 258C176 276 246 276 246 300C246 326 92 322 84 372H266C262 344 300 330 300 300C300 268 196 274 186 258Z")), evening: bridge, foot: 214, k: 1.2, near: 0.32 },
    { left: field(0.62, s("clay", "M136 268H208C204 284 188 288 178 288V304H194V310H150V304H166V288C156 288 140 284 136 268Z"), s("cream", "M172 268V240M172 240C160 232 150 244 148 264M172 240C184 232 194 244 196 264", { line: 3 })), evening: peaks, foot: 196, k: 1.15, near: 0.2 },
  ],
  "gandhi-hind-swaraj": [
    // The mills of Bombay, and lamps made by hand out of earth. Then the ones who walk.
    { left: field(0.6, ...[54, 98, 142, 246, 290].flatMap((x) => diya(x, 300))), evening: factory, foot: 214, k: 1.3, near: 0.34 },
    { left: field(0.2, s("rust", bird(52, 66, 0.7) + bird(92, 48, 0.56) + bird(128, 74, 0.5))), evening: walkers(8, false), foot: 220, k: 1.05, near: 0.44 },
  ],
  "franklin-autobiography": [
    // The lamp in the printing-house at eleven at night. Then the little book with a mark for every fault, and the axe on the grindstone.
    { left: field(0.62, ...put(candle, 62, 268, 1.2)), evening: [...candle, ...put(books, 74, 0)], foot: 206, k: 1.15, near: 0.5 },
    { left: field(0.6, ...put([s("cream", box(-28, -72, 56, 72)), s("rust", [0, 1, 2, 3, 4].map((i) => `M-22 ${-60 + i * 11}H22`).join("") + [-11, 0, 11].map((x) => `M${x} -66V-8`).join(""), { line: 1.1 }), s("red", [[-16, -54], [5, -43], [16, -54], [-5, -21]].map(([x, y]) => disc(x, y, 2.6)).join(""))], 78, 262, 0.92)), evening: grindstone, foot: 206, k: 1.2, near: 0.5 },
  ],
  "bacon-essays": [
    // Riches that come by sea. Then the arrow that flies in the dark.
    { left: field(0.34, ...put(ship, 120, 184, 0.3), ...put(ship, 226, 188, 0.4)), evening: [...put(ship, -124, 0, 0.7), ...ship, ...put(ship, 118, 0, 0.8)], foot: 206, k: 0.94, near: 0.34 },
    { left: field(0.2, ...put(arrows, 170, 118, 0.8)), evening: arrows, foot: 196, k: 1.3, near: 0.4 },
  ],
};

/** For a chapter the reader brought nothing is known of its words, so these are only good to come upon. */
const ANY: Find[] = [
  { left: field(0.36, ...put(home(0, 40, "rust"), 168, 244)), evening: [...put(home(0, 46), -52, 4), ...home(0, 62, "rust")], foot: 218, near: 0.36 },
  { left: field(0.34, ...put(mill, 178, 240, 0.9)), evening: mill, foot: 216, k: 1.3, near: 0.36 },
  { left: field(0.2, ...put(balloon, 176, 176, 0.72)), evening: balloon, foot: 212, k: 1.1, near: 0.36 },
  { left: field(0.34, ...put(church, 158, 242, 0.8)), evening: [...put(balloon, 110, -28, 0.5), ...church], foot: 216, k: 1.05, near: 0.34 },
];

/** Where the evening opens under the last line, away from the sun. On a phone that opening is the one the scene already fills. */
export function findsOf(bookId: string, at: number, evening: number | null): Sheet[] {
  const all = FINDS[bookId] ?? ANY;
  const one = at > 0 ? all[(at - 1) % all.length] : null;
  if (!one) return [];
  return [...(one.left ? [one.left] : []), ...(evening === null ? [] : [sheet(one.near ?? 0.36, ...put(one.evening, evening, one.foot, one.k))])];
}

/** Lays each new sheet right behind the first one that is nearer to the eye. */
export function among(sheets: Sheet[], more: Sheet[]): Sheet[] {
  const all = [...sheets];
  for (const one of more) {
    const before = all.findIndex((other) => other.near > one.near);
    all.splice(before < 0 ? all.length : before, 0, one);
  }
  return all;
}
