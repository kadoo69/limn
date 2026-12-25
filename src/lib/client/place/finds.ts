import { arch, bird, box, disc, house, smoke } from "./shapes";
import { field, put, s, type Sheet } from "./sheets";

/*
 * Every part after the first has something in its place that was not there before, taken from the words of that part.
 * It stands on the left page, in the field of the thing in the middle. All are drawn around their own foot, at 0 0.
 */

const ring = (x: number, y: number, r: number) => `${disc(x, y, r)}M${x - r} ${y}H${x + r}M${x} ${y - r}V${y + r}`;
const flame = (x: number, y: number, k = 1) => put([s("red", "M0 -18C8 -10 8 0 0 2C-8 0 -8 -10 0 -18Z")], x, y, k)[0].d;
const star = (x: number, y: number, r: number) => `M${x} ${y - r}Q${x + r * 0.14} ${y - r * 0.14} ${x + r} ${y}Q${x + r * 0.14} ${y + r * 0.14} ${x} ${y + r}Q${x - r * 0.14} ${y + r * 0.14} ${x - r} ${y}Q${x - r * 0.14} ${y - r * 0.14} ${x} ${y - r}Z`;
const home = (x: number, w: number, ink: "umber" | "rust" | "clay" = "umber") => { const h = house(x - w / 2, 0, w); return [s(ink, h.walls + h.roof), s("lamp", h.window)]; };

const church = [s("rust", box(12, -38, 54, 38) + "M8 -38L20 -58H58L70 -38Z"), s("umber", box(-15, -74, 30, 74) + "M-20 -74L0 -112L20 -74Z" + box(-1.3, -126, 2.6, 16) + box(-5, -121, 10, 2.6)), s("lamp", arch(-9, -66, 18, 26) + [22, 38, 54].map((x) => arch(x - 4, -28, 8, 18)).join("")), s("red", "M-5.5 -45C-5 -58 5 -58 5.5 -45L8 -41H-8Z" + disc(0, -40, 2.2))];
const ship = [s("dark", "M-46 -16H48L36 0H-32Z"), s("umber", box(-3, -92, 3.4, 78) + box(-34, -20, 70, 4)), s("cream", "M4 -86C30 -70 34 -44 32 -24H4Z"), s("red", "M-6 -78C-28 -64 -36 -42 -36 -24H-6Z")];
const mill = [s("rust", "M-17 0L-11 -62H11L17 0Z" + "M-13 -62C-11 -76 11 -76 13 -62Z"), s("cream", [0.5, 2.07, 3.64, 5.21].map((a) => { const [c, d] = [Math.cos(a), Math.sin(a)]; const at = (l: number, w: number) => `${(l * c - w * d).toFixed(1)} ${(l * d + w * c - 62).toFixed(1)}`; return `M${at(5, 0)}L${at(46, 0)}L${at(46, 10)}L${at(12, 9)}Z`; }).join("")), s("red", disc(0, -62, 3.4)), s("lamp", arch(-4, -20, 8, 20))];
const balloon = [s("red", "M0 -112C34 -112 38 -76 10 -52H-10C-38 -76 -34 -112 0 -112Z"), s("cream", "M-7 -52C-22 -78 -18 -106 0 -112C18 -106 22 -78 7 -52Z"), s("umber", "M-9 -52L-6 -36M9 -52L6 -36", { line: 1.2 }), s("umber", box(-7, -36, 14, 10))];
const candle = [s("umber", "M-16 -4H16C14 2 -14 2 -16 -4Z" + box(-1, -40, 2, 6)), s("cream", box(-5, -36, 10, 32)), s("red", flame(0, -40, 0.9))];
const books = [s("rust", box(-30, -9, 58, 9)), s("umber", box(-25, -18, 48, 9)), s("clay", box(-28, -26, 52, 8)), s("cream", box(24, -7.4, 4, 6) + box(19, -16.4, 4, 6) + box(20, -24.6, 4, 5.4)), s("red", "M-20 -26L-13 -58L-4 -56L-11 -26Z")];
const diya = (x: number, y: number) => put([s("cream", "M-8 -5H9C7 2 -6 2 -8 -5Z"), s("red", flame(4, -6, 0.5))], x, y);
const arrows = [s("umber", [[-60, -40], [-22, -58], [16, -64], [54, -54]].map(([x, y]) => `M${x} ${y}l30 -7l0.500 2.200l-30 7Z`).join("")), s("red", [[-60, -40], [-22, -58], [16, -64], [54, -54]].map(([x, y]) => `M${x + 29} ${y - 11}l11 1.500l-9 7Z`).join(""))];

const FINDS: Record<string, Sheet[]> = {
  "william-james-habit": [
    // A latch-key taken out at a friend's door. The great fly-wheel of society. The ball of string let fall as it is being wound.
    field(0.34, ...put(home(0, 52, "rust"), 284, 196)),
    field(0.34, ...put(home(0, 46, "umber"), 70, 200)),
    field(0.62, s("red", "M150 292C180 306 214 296 238 303", { line: 2 }), s("red", disc(246, 295, 11))),
  ],
  "adam-smith-division-of-labour": [
    // The smith's fire and the fire engine a boy once minded. Bows, arrows and huts. The ships that make a market wide.
    field(0.5, s("umber", box(136, 304, 72, 70) + "M130 304L148 290H196L214 304Z"), s("lamp", arch(150, 318, 44, 56)), s("red", flame(164, 372, 1.4) + flame(181, 372, 1.8))),
    field(0.3, s("umber", [70, 172, 274].map((x) => `M${x - 26} 176C${x - 14} 146 ${x + 14} 146 ${x + 26} 176`).join(""), { line: 3 }), s("red", [70, 172, 274].map((x) => `M${x} 140L${x + 5} 150H${x + 1.2}V186H${x - 1.2}V150H${x - 5}Z`).join(""))),
    field(0.16, ...put(ship, 84, 160, 1.1), ...put(ship, 262, 160, 0.9)),
  ],
  "premchand-sahitya-ka-uddeshya": [
    // What is written wakes something in the one who reads. The writer pleads in the court of society. Then the fire goes from hand to hand.
    field(0.5, s("dark", box(298, 246, 3, 40)), s("red", flame(299.5, 246, 1.3))),
    field(0.5, s("dark", [38, 92, 300].map((x) => box(x, 244, 3, 42)).join("")), s("red", [38, 92, 300].map((x) => flame(x + 1.5, 244, 1.2)).join(""))),
    field(0.5, s("dark", [24, 62, 100, 262, 296, 326].map((x) => box(x, 242, 3, 44)).join("")), s("red", [24, 62, 100, 262, 296, 326].map((x) => flame(x + 1.5, 242, 1.2)).join(""))),
  ],
  "seneca-shortness-of-life": [
    // Money is guarded better than time. The path that leads up to what does not pass away.
    field(0.6, s("cream", [0, 1, 2, 3, 4].map((i) => box(248, 272 - i * 6, 24, 4.6)).join("") + [0, 1, 2].map((i) => box(276, 272 - i * 6, 24, 4.6)).join("") + box(304, 272, 24, 4.6))),
    field(0.05, s("cream", star(60, 60, 9) + star(296, 44, 11) + star(272, 88, 6) + star(100, 98, 5))),
  ],
  "emerson-self-reliance": [
    // Opinions put on and off as the wind blows and a newspaper directs. A star in the sky, and the wheel of Chance.
    field(0.4, s("cream", "M44 118L74 108L82 134L52 144ZM262 78L296 86L289 114L255 106ZM286 168L312 158L321 182L295 192Z"), s("rust", "M52 121L72 114M55 129L75 122M58 137L70 133M267 86L290 91M265 94L288 99M263 102L278 105M293 171L311 164M296 179L314 172", { line: 1.8 })),
    field(0.05, s("cream", star(66, 62, 14) + star(292, 90, 7) + star(256, 46, 6) + star(112, 40, 5))),
  ],
  "tagore-nationalism": [
    // Household lamps, and the machine. Then what the machine is hungry for.
    field(0.6, ...[[112, 306], [150, 322], [206, 314], [238, 330]].flatMap(([x, y]) => diya(x, y))),
    field(0.05, s("cream", star(76, 60, 9) + star(120, 34, 6) + star(286, 56, 11) + star(250, 96, 5))),
  ],
  "thoreau-walden": [
    // The railroad and the magnetic telegraph from Maine to Texas. A few pulls at the parish bell-rope.
    field(0.32, s("umber", [18, 128, 330].map((x) => box(x, 104, 3, 82) + box(x - 10, 112, 23, 3) + box(x - 7, 121, 17, 3)).join("")), s("umber", "M-80 116Q-30 128 12 112Q72 130 122 112Q230 134 324 112Q380 128 430 112M-80 126Q-30 138 14 121Q72 139 124 121Q230 143 326 121Q380 137 430 121", { line: 1 })),
    field(0.34, s("cream", smoke(298, 98, 0.86)), s("red", box(281, 152, 12, 30))),
  ],
  "wollstonecraft-rights-of-woman": [
    // Books that say how a woman should be taught, and the fire of her own mind. Then the cage left behind.
    field(0.62, ...put(books, 88, 218, 0.9)),
    field(0.4, s("rust", bird(66, 92, 0.6) + bird(100, 74, 0.5) + bird(238, 60, 0.6))),
  ],
  "mill-on-liberty": [
    // Truth hangs on a balance struck between two sides. Then two who speak, and what neither could see alone.
    field(0.5, s("umber", box(66, 150, 3, 130)), s("cream", "M69 152C90 142 102 162 124 152V184C102 194 90 174 69 184Z")),
    field(0.5, s("umber", box(248, 150, 3, 130)), s("red", "M251 152C272 142 284 162 306 152V184C284 194 272 174 251 184Z")),
  ],
  "marcus-aurelius-meditations": [
    // What belongs to the body is a stream. Then the houses people look for by the sea and in the mountains, and the fountain within.
    field(0.62, s("cream", "M166 258C176 276 246 276 246 300C246 326 92 322 84 372H266C262 344 300 330 300 300C300 268 196 274 186 258Z")),
    field(0.62, s("clay", "M136 268H208C204 284 188 288 178 288V304H194V310H150V304H166V288C156 288 140 284 136 268Z"), s("cream", "M172 268V240M172 240C160 232 150 244 148 264M172 240C184 232 194 244 196 264", { line: 3 })),
  ],
  "gandhi-hind-swaraj": [
    // The mills of Bombay, and lamps made by hand out of earth. Then the ones who walk.
    field(0.6, ...[54, 98, 142, 246, 290].flatMap((x) => diya(x, 300))),
    field(0.2, s("rust", bird(52, 66, 0.7) + bird(92, 48, 0.56) + bird(128, 74, 0.5))),
  ],
  "franklin-autobiography": [
    // The lamp in the printing-house at eleven at night. Then the little book with a mark for every fault, and the axe on the grindstone.
    field(0.62, ...put(candle, 62, 268, 1.2)),
    field(0.6, ...put([s("cream", box(-28, -72, 56, 72)), s("rust", [0, 1, 2, 3, 4].map((i) => `M-22 ${-60 + i * 11}H22`).join("") + [-11, 0, 11].map((x) => `M${x} -66V-8`).join(""), { line: 1.1 }), s("red", [[-16, -54], [5, -43], [16, -54], [-5, -21]].map(([x, y]) => disc(x, y, 2.6)).join(""))], 78, 262, 0.92)),
  ],
  "bacon-essays": [
    // Riches that come by sea. Then the arrow that flies in the dark.
    field(0.34, ...put(ship, 120, 184, 0.3), ...put(ship, 226, 188, 0.4)),
    field(0.2, ...put(arrows, 170, 118, 0.8)),
  ],
  "dostoevsky-white-nights": [
    // The knotted stick he raises for her. Then two who go home arm in arm. Then the star he sees when she has turned the corner.
    field(0.62, s("umber", "M96 300L128 196L133 198L101 302Z" + disc(131, 194, 6) + disc(121, 222, 4) + disc(111, 254, 4.4))),
    field(0.3, s("rust", "M300 240L303 222Q308 214 313 222L316 240ZM317 240L319 224Q323 217 327 224L333 240Z" + disc(308, 211, 4.4) + disc(323, 212, 4) + box(311, 224, 10, 2.4))),
    field(0.05, s("cream", star(196, 60, 13) + star(240, 34, 6) + star(150, 36, 5) + star(286, 74, 7))),
  ],
  "austen-pride-and-prejudice": [
    // The hat that is being trimmed. The carriage before the door. The fiddle that plays for the dance.
    field(0.62, ...put([s("cream", "M44 300C44 286 70 284 72 282C74 254 118 254 120 282C122 284 148 286 148 300C130 308 62 308 44 300Z"), s("red", "M71 283C84 290 108 290 121 283L122 275C108 282 84 282 70 275ZM120 280L142 292L136 296L118 286Z")], 90, 22)),
    field(0.24, s("umber", "M196 200C194 178 200 168 216 168H242C250 168 252 178 252 188H262V192H252C250 200 240 204 226 204C210 204 198 206 196 200Z"), s("dark", ring(208, 206, 10) + ring(246, 207, 9), { line: 2.4 }), s("lamp", box(212, 174, 11, 13) + box(228, 174, 11, 13))),
    field(0.62, ...put([s("rust", "M58 262C50 270 54 282 62 284C58 296 74 308 86 298C98 288 90 272 78 274C78 264 66 254 58 262Z"), s("dark", "M72 280L112 226L116 229L76 283ZM110 226L118 218L122 222L116 230Z"), s("umber", "M48 236L120 296", { line: 2 })], 90, 24)),
  ],
  "wilde-dorian-gray": [
    // The bee in the garden. The glass he sees himself in. The tea, and the knife beside it.
    field(0.6, s("dark", "M66 128C74 120 90 120 96 130C90 140 74 140 66 130Z"), s("straw", "M75 123.500H79V137H75ZM84 123.500H88V137H84Z"), s("cream", "M80 124C70 104 84 98 88 122ZM86 124C92 104 106 108 92 126Z")),
    field(0.6, s("umber", "M290 170C312 170 318 200 316 222C314 246 304 256 290 256C276 256 266 246 264 222C262 200 268 170 290 170ZM286 254H294V300H286ZM272 298H308V304H272Z"), s("cream", "M290 177C306 177 311 202 309 222C307 240 300 249 290 249C280 249 273 240 271 222C269 202 274 177 290 177Z")),
    field(0.62, s("umber", box(248, 268, 88, 6) + box(256, 274, 5, 40) + box(322, 274, 5, 40)), s("cream", "M270 268C258 258 262 240 276 238H296C308 240 312 256 302 268ZM282 238C282 230 290 230 290 238ZM305 248L320 238L322 242L308 258Z"), s("red", "M314 266L334 258L336 262L320 268Z")),
  ],
  "fitzgerald-great-gatsby": [
    // The great house next door, with its tower. The rosy room, where everything is blowing. Candles, and the telephone. The stars, when he has driven home.
    field(0.56, s("rust", "M274 292V226H282V178L292 156L302 178V226H362V292ZM276 226L286 210H360L364 226Z"), s("lamp", [288, 310, 330, 350].map((x) => arch(x - 4, 240, 8, 18)).join("") + arch(288, 188, 8, 18))),
    field(0.4, s("cream", "M20 60C60 74 36 118 78 124C52 140 66 172 30 178C40 140 12 110 20 60ZM324 52C288 72 312 108 268 118C296 130 284 168 318 176C308 138 336 104 324 52Z")),
    field(0.62, s("dark", "M282 300H322V294H314V262H306V244H298V262H290V294H282ZM290 236H314V244H290ZM276 226C288 216 316 216 328 226L326 236H318L314 230H290L286 236H278Z"), s("cream", box(40, 262, 6, 38) + box(58, 252, 6, 48) + box(76, 264, 6, 36)), s("red", flame(43, 260, 0.7) + flame(61, 250, 0.7) + flame(79, 262, 0.7))),
    field(0.05, s("cream", star(88, 50, 9) + star(128, 84, 5) + star(206, 40, 11) + star(236, 76, 5) + star(168, 62, 6) + star(290, 52, 7))),
  ],
  "shelley-frankenstein": [
    // The moon through the shutters. The coach that brings a face from home. A letter, and buds on the branch at the window.
    field(0.05, s("cream", disc(250, 86, 22))),
    field(0.22, s("umber", "M116 206C112 180 120 172 134 172H166C176 172 180 184 178 200L170 208H122Z"), s("dark", ring(128, 208, 11) + ring(168, 208, 11), { line: 2.6 }), s("lamp", box(130, 179, 13, 13) + box(150, 179, 13, 13))),
    field(0.42, s("umber", "M60 60C90 72 110 96 150 92M96 78C104 62 118 56 132 58M118 90C126 104 138 110 146 118", { line: 3 }), s("straw", disc(150, 91, 5) + disc(133, 57, 5) + disc(147, 120, 5) + disc(108, 66, 4) + disc(76, 66, 4))),
  ],
};

/** For a chapter the reader brought nothing is known of its words, so these are only good to come upon. */
const ANY: Sheet[] = [
  field(0.36, ...put(home(0, 40, "rust"), 168, 244)),
  field(0.34, ...put(mill, 178, 240, 0.9)),
  field(0.2, ...put(balloon, 176, 176, 0.72)),
  field(0.34, ...put(church, 158, 242, 0.8)),
];

/** What the part at this place in the book has found, if it is not the first. */
export function findsOf(bookId: string, at: number): Sheet[] {
  const all = FINDS[bookId] ?? ANY;
  return at > 0 ? [all[(at - 1) % all.length]] : [];
}
