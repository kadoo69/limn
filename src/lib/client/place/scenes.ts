import { type Frame, type Moment } from "./frame";
import type { Ink } from "./light";
import { findsOf } from "./finds";
import { arch, bird, blades, box, chimney, cloud, column, curtain, cypress, disc, edge, house, man, palm, pine, seeded, smoke, tree, under, wall } from "./shapes";
import { field, s, sheet, type Shape, type Sheet } from "./sheets";

export type { Shape, Sheet };

/** From the first line of a part to the last. Lengths are in units of the field. */
export type Span = [from: number, to: number];
/** A piece that moves as the part is read. over: the group of sheets it lies on. */
export interface Moving { over: "far" | "mid"; shapes: Shape[]; x?: Span; y?: Span; scale?: Span; scaleY?: Span; turn?: Span; about?: [number, number] }
export interface Scene {
  sheets: Sheet[];
  moving: Moving[];
  /** How large the sun is, and where it stands at first light, in full day and in the evening. */
  sun: { r: number; way: [number, number][] };
}

/** The ground the thing in the middle stands on. It keeps its feet there however near it is. */
export const GROUND = 262;

class View {
  readonly rise: (x: number) => number;
  readonly floor: number;
  constructor(readonly f: Frame, readonly m: Moment) {
    this.rise = edge(f.l, f.r);
    this.floor = f.b + 24;
  }

  random(seed: number) {
    return seeded(seed * 97 + this.m.at * 1013 + 7);
  }

  /** The line of a hill. lift: how much higher it stands at the sides of the window. */
  hill(y: number, swell: number, wave: number, seed: number, lift = 0) {
    const start = this.random(seed)() * 6.28 + seed;
    const high = this.f.wide ? lift : lift * 0.3;
    return (x: number) => y + swell * Math.sin(x / wave + start) + swell * 0.36 * Math.sin(x / (wave * 0.43) + start * 2.3) - high * this.rise(x);
  }

  land(ink: Ink, line: (x: number) => number): Shape {
    return { ink, d: under(this.f.l - 60, this.f.r + 60, line, this.floor) };
  }

  /** Things standing along a line, unevenly, across the whole window. clear: the ground kept free for the thing in the middle. */
  along(step: number, seed: number, cut: (x: number, random: () => number) => string, clear?: [number, number]): string {
    const random = this.random(seed);
    let d = "";
    for (let x = this.f.l - step; x < this.f.r + step; x += step * (0.66 + random() * 0.68)) if (!clear || x < clear[0] || x > clear[1]) d += cut(x, random);
    return d;
  }

  /** How far from the edge of the window something stands. Beside a book that fills the window it is at the very edge, so it does not look in at the opening. */
  beside(far: number, half = 22): number {
    return Math.min(far, Math.max(0, this.f.bl - this.f.l - half));
  }

  /** Tall things in the two margins, highest at the edge of the window. On a phone, one small one at each side of the opening. */
  sides(seed: number, cut: (x: number, foot: number, h: number, side: 1 | -1, random: () => number) => string, { foot = 560, tall = 470, step = 74, out = 0 } = {}): string {
    const random = this.random(seed);
    const { l, r, bl, br, wide } = this.f;
    let d = "";
    for (const side of [-1, 1] as const) {
      if (!wide) {
        d += cut(side < 0 ? l + 4 : r - 4, 336, tall * 0.38, side, random);
        continue;
      }
      const room = side < 0 ? bl - l : r - br;
      // There is always room for one.
      const last = Math.max(room - 34 + out, 1);
      for (let at = this.beside(22 + out + random() * 22); at < last; at += step * (0.8 + random() * 0.4)) {
        const h = tall * (1 - 0.42 * (at / room)) * (0.9 + random() * 0.2);
        d += cut(side < 0 ? l + at : r - at, foot + at * 0.12, h, side, random);
      }
    }
    return d;
  }

  /** The ground closest to the eye, with whatever grows on it, and in a margin one more bank below it. */
  fore(grows: "reeds" | "grass" = "grass"): Sheet[] {
    const { wide } = this.f;
    const line = this.hill(wide ? 484 : 326, 10, 130, 91, -44);
    const [step, h] = grows === "reeds" ? [46, 92] : [34, 46];
    const tufts = (on: (x: number) => number, seed: number, size: number) => this.along(step * size, seed, (x, random) => blades(x, on(x) + 8, h * size * (0.6 + random() * 0.6), grows === "reeds" ? 7 : 6, random));
    // On a phone the near ground is seen twice: small in the opening above the page, and whole under its last line.
    const last = wide ? this.hill(654, 14, 150, 93, 34) : this.hill(this.f.b - 66, 9, 120, 93, 20);
    if (!wide) {
      const bank = this.hill(this.f.b - 150, 11, 140, 95, -30);
      return [
        { near: 0.9, shapes: [this.land("umber", line), { ink: "umber", d: tufts(line, 92, 0.62) }] },
        { near: 0.95, shapes: [this.land("umber", bank), { ink: "umber", d: tufts(bank, 96, 1) }] },
        { near: 1, shapes: [this.land("dark", last), { ink: "dark", d: tufts(last, 94, 1.5) }] },
      ];
    }
    return [
      { near: 0.92, shapes: [this.land("umber", line), { ink: "umber", d: tufts(line, 92, 1) }] },
      { near: 1, shapes: [this.land("dark", last), { ink: "dark", d: tufts(last, 94, 1.9) }] },
    ];
  }

  /** Clouds and birds, a few of each, as the moment has them. */
  sky(low = 70, indoors = false): Sheet[] {
    const random = this.random(5);
    const { l, r, t } = this.f;
    // Each has its own stretch of the sky, clear of the edges of the window.
    const many = this.m.clouds * (this.f.wide ? 2 : 1);
    const room = (r - l - 40) / Math.max(1, many);
    const clouds = Array.from({ length: many }, (_, i) => {
      const w = Math.min(room - 20, 70 + random() * 90);
      return cloud(l + 24 + room * i + random() * (room - w - 14), Math.max(t + 92, -30) + random() * low, w);
    }).join("");
    const birds = Array.from({ length: indoors ? 0 : this.m.birds }, (_, i) => bird(70 + i * 34 + random() * 26, 52 + random() * 46, 0.42 + random() * 0.34)).join("");
    return [...(clouds ? [{ near: 0.03, shapes: [{ ink: "cloud", d: clouds } as Shape] }] : []), ...(birds ? [{ near: 0.4, shapes: [{ ink: "rust", d: birds } as Shape] }] : [])];
  }

  /** The sun comes up behind the thing in the middle, crosses the sky over it, and goes down over the far land. */
  sun(r: number, rise: [number, number], horizon: number): Scene["sun"] {
    const { wide } = this.f;
    const x = this.m.flip ? 344 - rise[0] : rise[0];
    // With two pages it goes down on the other side of the thing in the middle, still in the opening, so a glance to the left says how late it is.
    const end = wide && x > 172 ? 94 : 250;
    return { r, way: [[x, rise[1]], [wide ? (x + end) / 2 : 172, rise[1] - 62], [end, horizon - r * 0.8]] };
  }
}


type Draw = (v: View) => Scene;

/** Thoreau: Walden Pond, sounded with a line until its deepest place was found. */
const pond: Draw = (v) => {
  const far = v.hill(146, 20, 190, 1, 64);
  const mid = v.hill(166, 9, 120, 2, 40);
  const water = (y: number, seed: number) => v.hill(y, 2.4, 40, seed);
  const bank = v.hill(v.f.wide ? 392 : 306, 13, 120, 7, 96);
  const glint = (y: number, seed: number) => v.along(150, seed, (x, random) => { const w = 26 + random() * 60; const at = y + random() * 22; return `M${x} ${at}q${w / 2} -2.600 ${w} 0q${-w / 2} 2.600 ${-w} 0Z`; });
  return {
    sheets: [
      ...v.sky(),
      sheet(0.12, v.land("sand", far)),
      sheet(0.2, v.land("straw", mid), s("straw", v.along(17, 3, (x, random) => pine(x, mid(x) + 5, 24 + random() * 22)))),
      sheet(0.3, s("clay", v.along(27, 4, (x, random) => pine(x, 198, 58 + random() * 58 + 60 * v.rise(x), random), v.m.flip ? [28, 128] : [216, 316])), v.land("clay", () => 196)),
      field(0.36, s("umber", box(238, 142, 68, 40)), s("rust", "M228 146L272 108L316 146ZM290 104H300V130H290Z"), s("lamp", box(250, 154, 13, 13)), s("cream", box(280, 151, 14, 31))),
      sheet(0.38, v.land("straw", water(184, 5)), s("cream", glint(192, 11))),
      sheet(0.46, v.land("clay", water(214, 6)), s("straw", glint(222, 12))),
      sheet(0.56, v.land("rust", water(262, 8)), s("clay", glint(276, 13))),
      sheet(0.72, v.land("rust", bank)),
      sheet(0.8, s("umber", v.sides(9, (x, foot, h, _, random) => pine(x, foot, h * 1.12, random), { step: 104 }))),
      sheet(0.84, v.land("rust", v.hill(v.f.wide ? 446 : 330, 9, 90, 10, 60))),
      ...v.fore("reeds"),
    ],
    moving: [
      { over: "mid", shapes: [s("red", box(170.8, 178, 2.6, 118))], scaleY: [0.18, 1], about: [172, 178] },
      { over: "mid", shapes: [s("red", "M172 290C182 299 182 313 172 315C162 313 162 299 172 290Z")], y: [-97, 0] },
      { over: "mid", shapes: [s("dark", "M110 170C132 179 186 179 208 168C204 189 190 196 160 196C130 196 116 187 110 170Z"), s("umber", man(146, 181, 0.78)), s("cream", "M136 136C138 126 154 126 156 136L163 138H129Z"), s("umber", "M150 148L174 160L172 166L148 158Z")] },
    ],
    sun: v.sun(40, [92, 96], 134),
  };
};

/** Seneca: life is long enough if you know how to use it. The sand runs down as the part is read, on a terrace over the hills of Rome. */
const hourglass: Draw = (v) => {
  const far = v.hill(170, 24, 170, 1, 60);
  const near = v.hill(206, 13, 130, 2, 44);
  const { l, r } = v.f;
  const spans = Array.from({ length: Math.ceil((r - l) / 34) + 2 }, (_, i) => l - 20 + i * 34);
  const water = under(l - 60, r + 60, () => 150, 240) + spans.map((x) => arch(x, 160, 22, 90)).join("");
  const [shafts, hollows] = v.f.wide ? [column(v.f.l + v.beside(62, 32), 566, 430), column(v.f.r - v.beside(66, 32), 566, 430)].reduce<[string, string]>((a, c) => [a[0] + c[0], a[1] + c[1]], ["", ""]) : ["", ""];
  const rail = v.f.wide ? 452 : 316;
  return {
    sheets: [
      ...v.sky(50),
      sheet(0.1, v.land("sand", far)),
      // The arches that carried water into the city, crossing the whole valley.
      sheet(0.17, s("sand", water, { holes: true })),
      sheet(0.25, v.land("straw", near), s("clay", v.along(58, 3, (x, random) => cypress(x, near(x) + 6, 34 + random() * 40), [96, 250]))),
      field(0.32, s("cream", "M4 178L48 156L92 178V186H4ZM10 186H20V244H10ZM32 186H42V244H32ZM54 186H64V244H54ZM76 186H86V244H76ZM2 240H94V250H2Z")),
      sheet(0.4, v.land("clay", v.hill(246, 6, 110, 4, 30)), s("rust", v.along(70, 5, (x, random) => cypress(x, 256, 60 + random() * 70), [66, 262]))),
      field(0.44, s("rust", cypress(286, 262, 128) + cypress(314, 264, 92))),
      sheet(0.5, v.land("rust", v.hill(278, 5, 120, 6, 20))),
      field(0.54, s("sand", "M128 82H216C216 126 196 148 180 168C196 190 216 212 216 256H128C128 212 148 190 164 168C148 148 128 126 128 82Z"), s("cream", "M136 88H148C148 122 160 142 170 158C152 142 136 122 136 88ZM136 250C136 220 148 198 162 184C154 204 148 222 148 250Z")),
      field(0.58, s("umber", "M112 64H232V78H112ZM118 78H226V84H118ZM112 262H232V278H112ZM118 256H226V262H118Z"), s("dark", "M119 84H125V256H119ZM219 84H225V256H219Z")),
      sheet(0.7, v.land("rust", v.hill(v.f.wide ? 366 : 300, 10, 130, 7, 70)), s("umber", v.sides(8, (x, foot, h) => cypress(x, foot, h), { foot: 540, tall: 400, step: 92, out: 34 }))),
      ...(shafts ? [sheet(0.82, s("clay", shafts), s("rust", hollows))] : []),
      // The low wall of the terrace.
      sheet(0.94, s("umber", under(l - 60, r + 60, () => rail, v.floor)), s("rust", v.f.wide ? Array.from({ length: Math.ceil((r - l) / 30) + 1 }, (_, i) => box(l + i * 30, rail + 18, 13, 70)).join("") : "")),
      ...v.fore("grass"),
    ],
    moving: [
      { over: "mid", shapes: [s("rust", "M137 116C158 110 188 122 207 115C203 138 188 152 175 168H169C156 152 141 138 137 116Z")], scale: [1, 0.3], about: [172, 170] },
      { over: "mid", shapes: [s("red", box(170.6, 166, 2.8, 89))] },
      { over: "mid", shapes: [s("red", "M132 256C140 234 158 216 172 208C186 216 204 234 212 256Z")], scale: [0.42, 1], about: [172, 256] },
    ],
    sun: v.sun(44, [250, 118], 176),
  };
};

/** Premchand: literature as the torch that walks ahead of the crowd. The flame grows as the part is read. */
const torch: Draw = (v) => {
  const crowd = (y: number, size: number, step: number, seed: number) => v.along(step, seed, (x, random) => man(x, y + 40, size * (0.9 + random() * 0.24)));
  const village = v.random(3);
  const homes = Array.from({ length: Math.ceil((v.f.r - v.f.l) / 92) + 1 }, (_, i) => house(v.f.l + i * 92 + village() * 30, 216, 44 + village() * 22));
  const rays = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2; const at = (d: number, t: number) => `${(214 + d * Math.cos(t)).toFixed(1)} ${(104 + d * Math.sin(t)).toFixed(1)}`; return `M${at(66, a - 0.05)}L${at(i % 2 ? 132 : 108, a)}L${at(66, a + 0.05)}Z`; }).join("");
  return {
    sheets: [
      ...v.sky(30),
      sheet(0.1, v.land("sand", v.hill(186, 14, 170, 1, 60))),
      field(0.06, s("cream", rays)),
      sheet(0.18, s("straw", homes.map((h) => h.walls + h.roof).join("")), s("lamp", homes.map((h) => h.window).join("")), v.land("straw", v.hill(212, 4, 120, 2))),
      sheet(0.28, s("sand", crowd(224, 0.92, 33, 4))),
      sheet(0.38, s("clay", crowd(250, 1.1, 40, 5)), v.land("clay", v.hill(284, 4, 90, 6))),
      field(0.52, s("rust", man(20, 312, 1.24) + man(66, 314, 1.14)), s("dark", `${disc(172, 190, 13)}M150 304C148 264 146 226 160 212C168 206 178 206 186 210L206 168L215 172L196 226C196 252 198 276 202 304Z`), s("cream", "M159 187C158 172 186 172 186 187C178 182 167 182 159 187ZM156 226C168 236 184 236 194 226L196 252C182 262 164 262 152 252Z"), s("umber", "M203 178L211 130H221L215 180ZM202 120H230L225 136H207Z")),
      sheet(0.56, v.land("rust", v.hill(302, 5, 100, 7))),
      sheet(0.72, v.land("rust", v.hill(v.f.wide ? 372 : 312, 9, 110, 8, 70)), s("umber", v.sides(9, (x, foot, h, _, random) => tree(x, foot, h, random), { tall: 440, step: 150, foot: 560 }))),
      sheet(0.86, s("umber", crowd(v.f.wide ? 420 : 316, 1.7, 62, 10)), v.land("umber", v.hill(v.f.wide ? 452 : 336, 6, 120, 11))),
      sheet(0.94, s("umber", crowd(v.f.wide ? 500 : 342, 2.3, 92, 12)), v.land("umber", v.hill(v.f.wide ? 536 : 372, 6, 120, 13))),
      ...(v.f.wide ? [sheet(1, s("dark", crowd(v.f.b - 14, 3.3, 134, 14)))] : []),
    ],
    moving: [{ over: "mid", shapes: [s("red", "M226 52C222 70 240 82 240 102C240 116 230 124 216 124C201 124 192 114 194 98C195 88 203 82 204 70C210 76 211 82 211 86C220 78 218 64 226 52Z"), s("lamp", "M218 88C218 98 226 102 225 111C224 118 220 121 215 121C208 121 205 115 206 109C207 102 215 98 218 88Z")], scale: [0.8, 1.34], about: [216, 122] }],
    sun: v.sun(52, [214, 104], 196),
  };
};

/** James: a habit is a path worn by walking it. The walker gets further along as the part is read. */
const path: Draw = (v) => {
  const near = v.hill(206, 10, 120, 2, 50);
  const slope = v.hill(v.f.wide ? 356 : 300, 16, 150, 5, 110);
  return {
    sheets: [
      ...v.sky(),
      sheet(0.1, v.land("sand", v.hill(150, 28, 160, 1, 70))),
      sheet(0.18, v.land("straw", v.hill(182, 16, 140, 3, 60))),
      sheet(0.28, v.land("straw", near), s("clay", v.along(44, 4, (x, random) => pine(x, near(x) + 6, 30 + random() * 46, random), [120, 236]))),
      sheet(0.42, v.land("clay", v.hill(228, 3, 160, 6, 30))),
      field(0.44, s("cream", "M196 226C176 232 150 236 158 246C168 258 236 256 226 276C214 300 120 300 96 372H222C228 326 292 300 284 270C276 246 190 248 196 238C198 234 206 230 204 226Z")),
      field(0.62, s("rust", "M-2600 900V300C-1600 270 -500 300 -190 290C-110 270 -40 262 20 268C64 272 92 300 84 340L66 900ZM310 900L286 344C288 306 310 280 372 272C480 266 700 292 960 280C1500 270 2000 300 2800 290V900Z")),
      sheet(0.7, v.land("rust", slope), s("umber", v.sides(7, (x, foot, h, _, random) => pine(x, foot, h * 1.1, random), { tall: 460, step: 104 }))),
      sheet(0.84, v.land("rust", v.hill(v.f.wide ? 432 : 320, 12, 110, 8, 60))),
      ...v.fore(),
    ],
    moving: [{ over: "mid", shapes: [s("red", man(190, 292, 1.12)), s("clay", disc(190, 227, 9.2)), s("dark", "M180 224C180 214 200 214 200 224L205 226H175ZM207 246L216 292H213L203 250Z")], x: [0, 13], y: [0, -56], scale: [1, 0.42], about: [190, 292] }],
    sun: v.sun(44, [110, 100], 172),
  };
};

/** Smith: one pin, and many hands. It goes down the bench as the part is read, in a street of workshops. */
const pins: Draw = (v) => {
  const { l, r } = v.f;
  const teeth = Array.from({ length: Math.ceil((r - l) / 46) + 2 }, (_, i) => l - 20 + i * 46);
  const random = v.random(2);
  const stacks = teeth.filter((_, i) => i % 5 === 2).map((x) => ({ x: x + random() * 20, h: 78 + random() * 40 }));
  const roofs = v.random(3);
  const town = Array.from({ length: Math.ceil((r - l) / 58) + 1 }, (_, i) => house(l + i * 58 + roofs() * 14, 176, 46 + roofs() * 16));
  const yard = v.f.wide ? 420 : 316;
  // A barrel with its two hoops, or a box with its planks.
  const goods = (near: number, foot: number, k: number, seed: number): Sheet => {
    const kinds = v.random(seed + 20);
    const places = Array.from({ length: Math.ceil((r - l) / (86 * k)) + 1 }, (_, i) => ({ x: l - 14 + i * 86 * k + kinds() * 16, tub: kinds() > 0.42, h: (62 + kinds() * 22) * k }));
    const bodies = places.map(({ x, tub, h }) => (tub ? `M${x} ${foot}C${x - 9 * k} ${foot - h * 0.34} ${x - 9 * k} ${foot - h * 0.66} ${x} ${foot - h}H${x + 42 * k}C${x + 51 * k} ${foot - h * 0.66} ${x + 51 * k} ${foot - h * 0.34} ${x + 42 * k} ${foot}Z` : box(x, foot - h * 0.8, 62 * k, h * 0.8)));
    const bands = places.map(({ x, tub, h }) => (tub ? [0.3, 0.72].map((s) => box(x - 5 * k, foot - h * s, 52 * k, 3.4 * k)).join("") : [0.24, 0.5].map((s) => box(x, foot - h * s, 62 * k, 1.8 * k)).join("")));
    return sheet(near, s("umber", bodies.join("")), s("rust", bands.join("")));
  };
  return {
    sheets: [
      ...v.sky(40),
      sheet(0.09, s("sand", town.map((h) => h.walls + h.roof).join("")), v.land("sand", () => 150)),
      sheet(0.12, s("cream", stacks.map((c) => smoke(c.x, 128 - c.h, 0.8)).join(""))),
      sheet(0.2, s("straw", stacks.map((c) => chimney(c.x, 160, c.h + 20, 24)).join("") + `M${l - 60} 900V152${teeth.map((x) => `H${x}V112L${x + 46} 152`).join("")}H${r + 60}V900Z`), s("sand", teeth.map((x) => `M${x + 3} 146V124L${x + 28} 146Z`).join(""))),
      sheet(0.28, v.land("sand", () => 158), s("clay", teeth.map((x) => arch(x + 6, 172, 32, 58)).join("")), s("lamp", teeth.filter((_, i) => i % 3 !== 1).map((x) => arch(x + 10, 177, 24, 50)).join("")), s("sand", teeth.map((x) => box(x + 20.7, 170, 2.6, 60) + box(x + 6, 199, 32, 2.6)).join(""))),
      field(0.44, ...[34, 104, 174, 244, 314].flatMap((x, i) => [s(i % 2 ? "umber" : "rust", man(x, 292, 1.24)), s("cream", `M${x - 11} 218C${x - 11} 204 ${x + 11} 204 ${x + 11} 218ZM${x - 9} 250H${x + 9}L${x + 12} 292H${x - 12}Z`)])),
      field(0.56, s("umber", "M-6 272H350V285H-6ZM10 285H22V372H10ZM322 285H334V372H322Z")),
      sheet(0.6, v.land("clay", v.hill(346, 2, 160, 4))),
      sheet(0.74, s("umber", v.sides(5, (x, foot, h, side) => chimney(x, foot, h * 0.92, 54) + `M${x - side * 30} ${foot}V${foot - h * 0.34}L${x - side * 78} ${foot - h * 0.46}L${x - side * 126} ${foot - h * 0.34}V${foot}Z`, { step: 150, tall: 480 })), s("lamp", v.f.wide ? v.sides(5, (x, foot, h, side) => arch(x - side * 78 - 11, foot - h * 0.3, 22, 40), { step: 150, tall: 480 }) : "")),
      sheet(0.84, v.land("rust", v.hill(yard, 3, 150, 6, 20))),
      // Barrels and boxes waiting for the cart.
      goods(0.92, yard + 86, 1, 7),
      sheet(0.95, v.land("umber", () => yard + 78)),
      ...(v.f.wide ? [goods(0.98, 690, 1.7, 8), sheet(1, v.land("dark", () => 676))] : [goods(0.98, v.f.b - 40, 1.1, 8), sheet(1, v.land("dark", () => v.f.b - 48))]),
    ],
    moving: [{ over: "mid", shapes: [s("red", `${disc(36, 261, 9)}M42 258.500H100L112 261L100 263.500H42Z`)], x: [0, 214] }],
    sun: v.sun(38, [296, 70], 140),
  };
};

/** Emerson: every heart vibrates to that iron string. The light comes up behind it as the part is read. */
const ironString: Draw = (v) => {
  const near = v.hill(236, 10, 110, 3, 50);
  return {
    sheets: [
      ...v.sky(40),
      sheet(0.1, v.land("sand", v.hill(180, 26, 180, 1, 80))),
      sheet(0.18, v.land("straw", v.hill(212, 14, 140, 2, 60)), s("straw", v.along(24, 5, (x, random) => pine(x, 222, 26 + random() * 24)))),
      sheet(0.3, v.land("clay", near), s("clay", v.along(38, 4, (x, random) => pine(x, near(x) + 8, 60 + random() * 64, random), [96, 250]))),
      sheet(0.42, v.land("clay", v.hill(270, 6, 130, 6, 24))),
      field(0.5, s("cream", "M150 98H152.500V244H150ZM161 98H163.500V246H161ZM181 98H183.500V246H181ZM192 98H194.500V244H192Z"), s("red", "M170.200 98H174V248H170.200Z"), s("rust", "M124 66C104 96 104 142 126 176C142 200 142 222 136 246L150 254C160 226 158 200 144 176C128 150 124 118 138 92C146 78 140 62 124 66ZM220 66C240 96 240 142 218 176C202 200 202 222 208 246L194 254C184 226 186 200 200 176C216 150 220 118 206 92C198 78 204 62 220 66Z"), s("umber", "M126 90H218V100H126ZM128 242H216C218 262 206 284 172 284C138 284 126 262 128 242Z")),
      sheet(0.6, v.land("rust", v.hill(292, 8, 110, 7, 30)), s("rust", v.along(30, 8, (x, random) => blades(x, 300, 26 + random() * 18, 5, random)))),
      sheet(0.74, v.land("rust", v.hill(v.f.wide ? 382 : 314, 12, 120, 9, 80)), s("umber", v.sides(10, (x, foot, h, _, random) => pine(x, foot, h * 1.15, random), { step: 104 }))),
      sheet(0.84, v.land("rust", v.hill(v.f.wide ? 440 : 330, 10, 100, 11, 50))),
      ...v.fore(),
    ],
    moving: [],
    sun: v.sun(70, [172, 178], 196),
  };
};

/** Tagore: walls on every side, and one river that does not stop for them. The boat goes with it. */
const river: Draw = (v) => {
  const { l, r } = v.f;
  const steps = (x: number, side: number, foot: number) => `M${x - side * 170} ${foot}${Array.from({ length: 8 }, (_, i) => `V${foot - (i + 1) * 17}h${side * 21}`).join("")}V${foot}Z`;
  return {
    sheets: [
      ...v.sky(40),
      sheet(0.1, v.land("sand", v.hill(158, 14, 160, 1, 50)), s("sand", v.along(120, 2, (x, random) => palm(x, 168, 60 + random() * 34, random() * 0.3 - 0.15)))),
      field(0.18, s("sand", "M-2600 900V160H-20V148H8V160H36V148H64V160H92V148H120V160H148V196H204V160H232V148H260V160H288V148H316V160H344V148H372V160H2800V900Z"), s("cream", "M160 196H192C184 212 196 226 206 244H130C142 228 166 212 160 196Z")),
      field(0.32, s("clay", "M-2600 900V204H-14V190H18V204H50V190H82V204H112V240H222V204H248V190H280V204H312V190H344V204H2800V900Z"), s("straw", "M-2600 222H100V226H-2600ZM236 222H2800V226H236Z"), s("cream", "M130 240H206C198 256 218 270 262 300H74C112 274 138 258 130 240Z")),
      sheet(0.36, s("clay", v.along(200, 3, (x) => arch(x, 176, 44, 60) + disc(x + 22, 178, 19) + box(x - 6, 200, 56, 40), [-10, 350])), s("lamp", v.along(200, 3, (x) => arch(x + 14, 206, 16, 32), [-10, 350]))),
      field(0.5, s("cream", "M60 296C96 288 130 302 172 294C214 286 250 300 290 292L380 900H-10Z")),
      field(0.58, s("rust", "M-2600 900V252H-10V236H28V252H64V284C70 300 60 316 44 344L20 900ZM2800 900V252H354V236H316V252H280V284C276 300 288 318 306 344L330 900Z")),
      sheet(0.72, s("rust", v.f.wide ? steps(l + 150, 1, 520) + steps(r - 150, -1, 520) : ""), s("umber", v.sides(4, (x, foot, h, side, random) => palm(x, foot, h * 1.05, side * -0.1 - random() * 0.06), { step: 110, tall: 470 }))),
      sheet(0.84, s("rust", under(l - 60, r + 60, v.hill(v.f.wide ? 430 : 318, 9, 120, 6, 70), v.floor))),
      ...v.fore("reeds"),
    ],
    moving: [{ over: "mid", shapes: [s("dark", "M128 254C146 264 198 264 218 252C212 272 200 278 172 278C146 278 134 270 128 254Z"), s("red", "M170 178C196 196 206 222 204 248H170Z"), s("dark", "M166 172H170V256H166Z"), s("umber", man(150, 258, 0.6))], x: [0, -10], y: [-6, 44], scale: [0.62, 1.12], about: [172, 270] }],
    sun: v.sun(42, [236, 94], 140),
  };
};

/** Wollstonecraft: the cage is still there, and the door is open. Outside the arches is a garden. */
const cage: Draw = (v) => {
  const { l, r, t, wide } = v.f;
  const arches = Array.from({ length: Math.ceil((r - l) / 340) + 2 }, (_, i) => 38 + (Math.floor(l / 340) - 0 + i) * 340);
  const lawn = v.hill(222, 9, 110, 2);
  const [left, leftFolds] = curtain(l - 6, t - 40, v.floor, wide ? Math.min(210, v.f.bl - l + 14) : 70, -1);
  const [right, rightFolds] = curtain(r + 6, t - 40, v.floor, wide ? Math.min(210, r - v.f.br + 14) : 70, 1);
  return {
    sheets: [
      ...v.sky(40, true),
      sheet(0.1, v.land("sand", v.hill(196, 18, 130, 1))),
      sheet(0.18, s("straw", v.along(64, 3, (x, random) => tree(x, lawn(x) + 8, 70 + random() * 46, random)))),
      sheet(0.24, v.land("clay", lawn), s("rust", v.along(150, 5, (x, random) => cypress(x, lawn(x) + 8, 60 + random() * 40)))),
      sheet(0.3, s("sand", arches.map((x) => box(x + 131, 34, 6, 246) + box(x, 160, 268, 5)).join(""))),
      sheet(0.42, s("clay", `${box(l - 60, t - 60, r - l + 120, v.floor - t + 80)}${arches.map((x) => arch(x, 34, 268, 236)).join("")}`, { holes: true })),
      sheet(0.46, s("sand", `${arches.map((x) => arch(x - 9, 25, 286, 245) + arch(x, 34, 268, 236)).join("")}`, { holes: true })),
      sheet(0.5, s("umber", box(l - 60, 268, r - l + 120, 15)), s("rust", box(l - 60, 283, r - l + 120, 700))),
      field(0.56, s("dark", "M126 104V262M126 104C104 108 100 132 100 152V262M126 104C84 106 74 130 74 152V262M126 104C148 108 152 132 152 152V262M126 104C168 106 178 130 178 152V170M178 232V262M126 104a8 8 0 1 1 0.100 0", { line: 3 }), s("dark", "M68 148H184V154H68ZM66 256H186V268H66Z"), s("dark", "M178 170L212 180V244L178 232M190 174V236M201 177V240", { line: 3 })),
      sheet(0.82, s("rust", left + right), s("umber", leftFolds + rightFolds)),
      sheet(0.7, s("rust", box(l - 60, wide ? 520 : 340, r - l + 120, 900))),
      sheet(1, v.land("dark", v.hill(wide ? 660 : 356, 3, 150, 9))),
    ],
    moving: [{ over: "mid", shapes: [s("red", "M206 128C216 116 230 114 240 120C246 96 268 78 292 76C288 96 280 114 266 124C284 122 300 126 312 136C292 142 270 146 252 144C236 148 222 142 216 134L200 138Z")], x: [-26, 22], y: [44, -22], scale: [0.8, 1.06], about: [240, 130] }],
    sun: v.sun(40, [232, 128], 206),
  };
};

/** Mill: if all mankind minus one were of one opinion. The one stands a little taller as the part is read. */
const minusOne: Draw = (v) => {
  const people = (foot: number, size: number, step: number, seed: number, clear?: [number, number]) => v.along(step, seed, (x, random) => man(x, foot, size * (0.94 + random() * 0.14)), clear);
  const roofs = v.random(3);
  const domes = v.along(150, 4, (x, random) => { const w = 40 + random() * 30; return box(x, 176, w, 60) + disc(x + w / 2, 178, w * 0.42) + box(x + w / 2 - 1.5, 178 - w * 0.62, 3, 16); });
  const town = Array.from({ length: Math.ceil((v.f.r - v.f.l) / 60) + 1 }, (_, i) => box(v.f.l + i * 60 + roofs() * 10, 190 - roofs() * 30, 50, 80)).join("");
  return {
    sheets: [
      ...v.sky(40),
      sheet(0.1, s("sand", domes + town), v.land("sand", () => 214)),
      sheet(0.2, v.land("straw", v.hill(226, 6, 130, 1)), s("sand", people(262, 1.02, 33, 5))),
      sheet(0.34, v.land("clay", () => 280), s("clay", people(290, 1.26, 40, 6, [136, 208]))),
      sheet(0.62, v.land("rust", () => 320), s("rust", people(332, 1.62, 54, 7, [112, 232]))),
      sheet(0.76, s("umber", people(v.f.wide ? 404 : 366, 2.1, 78, 8, v.f.wide ? undefined : [40, 304])), v.land("umber", () => (v.f.wide ? 392 : 352))),
      ...(v.f.wide ? [sheet(0.9, s("umber", v.sides(9, (x, foot, h) => man(x, foot + 60, h / 82), { step: 130, tall: 440, foot: 560 })))] : []),
      ...(v.f.wide ? [sheet(0.95, s("umber", people(548, 2.9, 112, 10)), v.land("umber", () => 536)), sheet(1, s("dark", people(v.f.b + 26, 4, 156, 11)))] : []),
    ],
    moving: [{ over: "mid", shapes: [s("red", man(172, 334, 1.86))], y: [14, -14] }],
    sun: v.sun(60, [172, 118], 204),
  };
};

/** Marcus Aurelius: walls within walls, and a lamp in the quiet place at the middle. */
const citadel: Draw = (v) => {
  const { l, r } = v.f;
  const span = (y: number, tooth: number) => wall(y, l - 60, r + 60, tooth, v.floor);
  const tower = (x: number, y: number, w: number) => box(x, y, w, v.floor - y) + box(x - w * 0.14, y - 11, w * 1.28, 13) + wall(y - 10, x - w * 0.14, x + w * 1.1, w * 0.14, y);
  return {
    sheets: [
      ...v.sky(40),
      sheet(0.1, v.land("sand", v.hill(176, 26, 170, 1, 70))),
      sheet(0.18, v.land("straw", v.hill(208, 14, 130, 2, 50)), s("straw", v.along(60, 3, (x, random) => cypress(x, 214, 40 + random() * 40)))),
      field(0.3, s("cream", "M132 240V104L172 74L212 104V240Z"), s("rust", "M122 108L172 68L222 108Z"), s("dark", arch(156, 128, 32, 54))),
      sheet(0.38, s("straw", span(214, 8)), s("clay", v.along(170, 4, (x) => tower(x, 188, 28), [60, 284]))),
      field(0.42, s("clay", tower(84, 178, 24) + tower(236, 178, 24))),
      sheet(0.5, s("clay", span(250, 10)), s("umber", v.along(64, 5, (x, random) => cypress(x, 282, 50 + random() * 30), [100, 244]))),
      field(0.54, s("rust", tower(10, 210, 32) + tower(302, 210, 32))),
      sheet(0.58, s("rust", `${span(296, 12)}${v.f.wide ? "" : arch(150, 312, 44, 400)}`, { holes: true })),
      sheet(0.72, s("rust", v.f.wide ? span(392, 17) : ""), s("umber", v.sides(6, (x, foot, h) => tower(x - 34, foot - h * 0.86, 68), { step: 128, tall: 460 })), s("lamp", v.f.wide ? v.sides(6, (x, foot, h) => arch(x - 7, foot - h * 0.86 + 40, 14, 34), { step: 128, tall: 460 }) : "")),
      sheet(0.84, v.land("rust", v.hill(v.f.wide ? 444 : 328, 10, 120, 7, 40))),
      ...v.fore(),
    ],
    moving: [{ over: "far", shapes: [s("red", "M174 138C173 150 184 156 183 168C182 175 178 179 172 179C165 179 161 174 162 166C163 158 172 152 174 138Z")], scale: [0.55, 1.12], about: [172, 178] }],
    sun: v.sun(34, [92, 92], 176),
  };
};

/** Gandhi: the spinning wheel, with its one thread. It turns as the part is read, in a village of the plain. */
const charkha: Draw = (v) => {
  const ground = v.hill(214, 5, 140, 2, 24);
  const random = v.random(3);
  const huts = Array.from({ length: Math.ceil((v.f.r - v.f.l) / 170) + 1 }, (_, i) => ({ x: v.f.l + i * 170 + random() * 60, w: 52 + random() * 22 })).filter((h) => h.x < 0 - h.w || h.x > 344);
  const hut = (x: number, foot: number, w: number) => ({ walls: box(x, foot - w * 0.5, w, w * 0.52), roof: `M${x - w * 0.2} ${foot - w * 0.44}C${x + w * 0.1} ${foot - w * 0.72} ${x + w * 0.3} ${foot - w * 0.98} ${x + w * 0.5} ${foot - w}C${x + w * 0.7} ${foot - w * 0.98} ${x + w * 0.9} ${foot - w * 0.72} ${x + w * 1.2} ${foot - w * 0.44}Z`, door: arch(x + w * 0.38, foot - w * 0.34, w * 0.24, w * 0.36) });
  const cut = huts.map((h) => hut(h.x, 226, h.w));
  const wheel = Array.from({ length: 5 }, (_, i) => { const a = (i / 5) * Math.PI; const [c, q] = [68 * Math.cos(a), 68 * Math.sin(a)]; return `M${132 + c} ${192 + q}L${132 - c} ${192 - q}`; }).join("");
  return {
    sheets: [
      ...v.sky(40),
      sheet(0.1, v.land("sand", v.hill(184, 9, 190, 1, 40)), s("sand", v.along(90, 4, (x, rnd) => tree(x, 194, 50 + rnd() * 30, rnd)))),
      sheet(0.22, v.land("straw", ground), s("clay", v.along(130, 5, (x, rnd) => palm(x, ground(x) + 6, 96 + rnd() * 50, rnd() * 0.3 - 0.15), [60, 340]))),
      sheet(0.3, s("straw", cut.map((h) => h.walls).join("")), s("rust", cut.map((h) => h.roof).join("")), s("lamp", cut.map((h) => h.door).join(""))),
      field(0.32, s("straw", box(212, 178, 104, 84)), s("rust", "M192 188C216 160 236 134 264 130C292 134 314 160 338 188Z"), s("lamp", arch(250, 208, 30, 54)), s("clay", palm(34, 262, 156, -0.02))),
      sheet(0.44, v.land("clay", v.hill(258, 4, 120, 6, 16))),
      sheet(0.62, v.land("rust", v.hill(v.f.wide ? 330 : 312, 6, 130, 7, 40)), s("rust", v.along(26, 8, (x, rnd) => blades(x, v.f.wide ? 340 : 320, 24 + rnd() * 16, 5, rnd), [30, 310]))),
      sheet(0.76, v.land("rust", v.hill(v.f.wide ? 396 : 330, 9, 110, 9, 70)), s("umber", v.sides(10, (x, foot, h, side, rnd) => palm(x, foot, h * 1.06, side * -0.08 - rnd() * 0.08), { step: 104 }))),
      sheet(0.84, v.land("rust", v.hill(v.f.wide ? 446 : 340, 9, 110, 11, 30))),
      ...v.fore(),
    ],
    moving: [
      { over: "mid", shapes: [s("umber", disc(132, 192, 70), { line: 9 }), s("umber", disc(132, 192, 13)), s("umber", wheel, { line: 5 }), s("cream", disc(132, 192, 5))], turn: [0, 260], about: [132, 192] },
      { over: "mid", shapes: [s("red", "M140 122L262 214M150 260L262 226M262 220C282 190 300 150 306 96", { line: 2.6 }), s("dark", `M40 276H304V290H40ZM126 200H138V278H126ZM256 222H267V278H256Z${disc(262, 220, 8)}`), s("cream", "M296 78C308 74 320 82 318 94C316 106 300 108 294 98C290 90 290 82 296 78Z")] },
    ],
    sun: v.sun(42, [260, 96], 164),
  };
};

/** Franklin: a printer who set out to correct himself. The press comes down as the part is read, and the sheets hang drying over it. */
const press: Draw = (v) => {
  const { l, r, t, wide } = v.f;
  const windows = Array.from({ length: Math.ceil((r - l) / 330) + 2 }, (_, i) => 52 + (Math.floor(l / 330) + i) * 330);
  const roofs = v.random(2);
  const town = Array.from({ length: Math.ceil((r - l) / 62) + 1 }, (_, i) => house(l + i * 62 + roofs() * 14, 210, 48 + roofs() * 16));
  const sheets = Array.from({ length: Math.ceil((r - l) / 62) + 1 }, (_, i) => l + i * 62 + 8).filter((x) => x < 60 || x > 246);
  const rope = (x: number) => 66 + 7 * Math.sin(x / 74);
  const posts = v.sides(5, (x, foot, h) => box(x - 17, t - 40, 34, foot - t + 400) + box(x - 26, foot - h * 0.62, 52, 14), { step: 150, tall: 470 });
  const shelf = v.f.wide ? v.sides(5, (x, foot, h, side) => [0, 1, 2].map((i) => box(x - side * 17 - (side < 0 ? 0 : 118), foot - h * 0.6 + i * 84, 118, 9) + [8, 30, 48, 74, 92].map((b, j) => box(x - side * 17 - (side < 0 ? 0 : 118) + b, foot - h * 0.6 + i * 84 - 34 - ((i + j) % 3) * 8, 15, 34 + ((i + j) % 3) * 8)).join("")).join(""), { step: 150, tall: 470 }) : "";
  return {
    sheets: [
      ...v.sky(40, true),
      sheet(0.12, s("straw", town.map((h) => h.walls + h.roof).join("") + v.along(330, 3, (x) => `M${x} 210V120L${x + 12} 70L${x + 24} 120V210Z`)), s("lamp", town.map((h) => h.window).join(""))),
      sheet(0.32, s("sand", `${box(l - 60, t - 60, r - l + 120, v.floor - t + 80)}${windows.map((x) => box(x, 36, 240, 168)).join("")}`, { holes: true }), s("sand", windows.map((x) => box(x + 77, 36, 6, 168) + box(x + 157, 36, 6, 168) + box(x, 116, 240, 6)).join(""))),
      sheet(0.36, s("cream", windows.map((x) => box(x - 8, 204, 256, 9)).join(""))),
      sheet(0.42, s("umber", under(l - 60, r + 60, rope, 0, 9).replace(/V0\.0Z$/, "") + "", { line: 2 })),
      sheet(0.44, s("cream", sheets.map((x) => box(x, rope(x) + 3, 48, 62)).join("")), s("clay", sheets.map((x) => [0, 1, 2, 3, 4].map((i) => box(x + 8, rope(x) + 16 + i * 9, i === 4 ? 18 : 32, 2.4)).join("")).join(""))),
      sheet(0.48, s("rust", box(l - 60, 290, r - l + 120, 800))),
      field(0.52, s("umber", "M106 92H124V290H106ZM220 92H238V290H220ZM98 82H246V104H98ZM100 132H244V144H100Z"), s("dark", "M94 252H250V270H94ZM90 286H254V300H90Z"), s("cream", box(128, 243, 88, 9)), s("red", box(136, 240, 72, 4))),
      sheet(0.8, s("umber", posts), s("rust", shelf)),
      sheet(0.9, s("umber", under(l - 60, r + 60, () => (wide ? 430 : 326), v.floor))),
      sheet(1, s("dark", under(l - 60, r + 60, () => (wide ? 640 : 348), v.floor) + v.along(130, 7, (x, rnd) => [0, 1, 2, 3, 4].slice(0, 2 + Math.floor(rnd() * 4)).map((i) => box(x + rnd() * 5, (wide ? 640 : 348) - (i + 1) * 14, 92, 13)).join("")))),
    ],
    moving: [{ over: "mid", shapes: [s("dark", "M165 146H179V188H165ZM172 166L270 154V162L172 176Z"), s("rust", box(128, 186, 88, 14))], y: [0, 40] }],
    sun: v.sun(30, [212, 92], 214),
  };
};

/** Bacon: the ship going out between the pillars that were once the end of the world. */
const pillars: Draw = (v) => {
  const wave = (y: number, swell: number, seed: number) => v.hill(y, swell, 26, seed);
  const sides = v.f.wide ? [column(v.f.l + v.beside(74, 38), 610, 560), column(v.f.r - v.beside(78, 38), 610, 560)] : [];
  const crest = (y: number, seed: number) => v.along(120, seed, (x, random) => { const w = 34 + random() * 50; return `M${x} ${y + random() * 14}q${w / 2} -4 ${w} 0q${-w / 2} 3 ${-w} 0Z`; });
  return {
    sheets: [
      ...v.sky(60),
      sheet(0.09, v.land("sand", (x) => 214 - 74 * v.rise(x) ** 1.4 - 5 * Math.sin(x / 60))),
      sheet(0.18, v.land("straw", wave(206, 2, 2)), s("cream", crest(214, 3))),
      sheet(0.37, v.land("clay", wave(236, 3.2, 4)), s("straw", crest(248, 5))),
      sheet(0.5, v.land("rust", wave(266, 4.4, 6)), s("clay", crest(280, 7))),
      field(0.56, s("sand", "M20 74H72V300H20ZM272 74H324V300H272Z"), s("cream", "M8 48H84V60H8ZM14 60H78V74H14ZM10 286H82V304H10ZM260 48H336V60H260ZM266 60H330V74H266ZM262 286H334V304H262Z"), s("straw", [28, 39, 50, 61, 280, 291, 302, 313].map((x) => box(x, 82, 4, 200)).join(""))),
      sheet(0.6, v.land("rust", wave(v.f.wide ? 306 : 300, 5, 8))),
      sheet(0.72, v.land("umber", wave(v.f.wide ? 372 : 324, 7, 9))),
      ...(sides.length ? [sheet(0.78, s("clay", sides.map((c) => c[0]).join("")), s("rust", sides.map((c) => c[1]).join("")))] : []),
      sheet(0.9, { ink: "umber", d: under(v.f.l - 60, v.f.r + 60, v.hill(v.f.wide ? 440 : 344, 9, 34, 10, 20), v.floor) }),
      sheet(0.95, { ink: "umber", d: under(v.f.l - 60, v.f.r + 60, v.hill(v.f.wide ? 526 : 372, 11, 42, 11, 20), v.floor) }),
      ...(v.f.wide ? [sheet(1, { ink: "dark", d: under(v.f.l - 60, v.f.r + 60, v.hill(646, 15, 60, 12, 20), v.floor) })] : []),
    ],
    moving: [{ over: "far", shapes: [s("dark", "M168 92H173V212H168Z"), s("red", "M164 104C132 124 124 160 130 196H164ZM177 100C210 122 220 160 214 196H177Z"), s("umber", "M114 202H232C224 226 210 236 172 236C140 236 122 226 114 202Z"), s("cream", "M122 210H226L224 215H124Z"), s("dark", "M173 86L194 92L173 98Z")], x: [-14, 26], y: [10, -28], scale: [1.12, 0.6], about: [172, 232] }],
    sun: v.sun(56, [190, 130], 206),
  };
};

/** A chapter the reader brought: the sun comes up over it as it is read. */
const plain: Draw = (v) => {
  const lane = v.hill(256, 9, 150, 4, 30);
  return {
    sheets: [
      ...v.sky(60),
      field(0.36, s("rust", bird(238, 84, 0.8) + bird(268, 104, 0.6) + bird(70, 96, 0.7))),
      sheet(0.1, v.land("sand", v.hill(168, 28, 190, 1, 80))),
      sheet(0.18, v.land("straw", v.hill(200, 18, 150, 2, 60))),
      sheet(0.28, v.land("straw", v.hill(228, 13, 120, 3, 50)), s("clay", v.along(70, 6, (x, random) => tree(x, 236, 38 + random() * 26, random)))),
      sheet(0.42, v.land("clay", lane), s("rust", v.along(110, 5, (x, random) => cypress(x, lane(x) + 8, 60 + random() * 50), [100, 260]))),
      field(0.46, s("rust", cypress(56, 276, 112) + cypress(84, 278, 76)), s("umber", tree(262, 280, 150))),
      sheet(0.58, v.land("rust", v.hill(292, 9, 120, 7, 40))),
      sheet(0.72, v.land("rust", v.hill(v.f.wide ? 376 : 312, 12, 130, 8, 90)), s("umber", v.sides(9, (x, foot, h, _, random) => tree(x, foot, h, random), { tall: 460, step: 140 }))),
      sheet(0.84, v.land("rust", v.hill(v.f.wide ? 440 : 330, 11, 110, 10, 50))),
      ...v.fore(),
    ],
    moving: [],
    sun: v.sun(46, [172, 172], 186),
  };
};

/** Somebody in a long gown, as cut from paper. */
const lady = (x: number, foot: number, k: number) => {
  const at = (dx: number, up: number) => `${(x + dx * k).toFixed(1)} ${(foot - up * k).toFixed(1)}`;
  return `${disc(x, foot - 62 * k, 7.4 * k)}${disc(x - 5 * k, foot - 67 * k, 4 * k)}M${at(-20, 0)}C${at(-15, 18)} ${at(-8, 34)} ${at(-7, 42)}L${at(-9, 51)}Q${at(0, 57)} ${at(9, 51)}L${at(7, 42)}C${at(8, 34)} ${at(15, 18)} ${at(20, 0)}Z`;
};

/** Dostoevsky: a bridge over a canal in a night that does not get dark. He comes nearer to the girl at the rail as the part is read. */
const canal: Draw = (v) => {
  const { l, r, wide } = v.f;
  const facades = (step: number, foot: number, low: number, seed: number) => {
    const random = v.random(seed);
    return Array.from({ length: Math.ceil((r - l) / step) + 2 }, (_, i) => ({ x: l - 20 + i * step, w: step - 1, h: low + random() * low * 0.5, foot, lit: random() }));
  };
  type Front = ReturnType<typeof facades>[number];
  const walls = (all: Front[]) => all.map(({ x, w, h, foot }) => box(x, foot - h, w, h) + box(x - 2, foot - h, w + 4, 4)).join("");
  const panes = (all: Front[], which: (lit: number) => boolean) => all.map(({ x, w, h, foot, lit }) => [0, 1, 2].flatMap((c) => [0, 1, 2].filter((row) => 16 + row * 19 < h - 14).map((row) => (which((lit * 7 + c * 0.31 + row * 0.47) % 1) ? box(x + w * (0.16 + c * 0.27), foot - h + 14 + row * 19, w * 0.13, 10) : ""))).join("")).join("");
  const far = facades(46, 196, 50, 1);
  const near = facades(66, 226, 74, 2).filter(({ x }) => x < 26 || x > 262);
  const rail = wide ? 446 : 314;
  const glint = (y: number, seed: number) => v.along(110, seed, (x, random) => { const w = 24 + random() * 54; const at = y + random() * 20; return `M${x} ${at}q${w / 2} -2.400 ${w} 0q${-w / 2} 2.400 ${-w} 0Z`; });
  const lamp = (x: number, foot: number, h: number) => `${box(x - 2.4, foot - h, 4.8, h)}${box(x - 7, foot - 12, 14, 12)}${box(x - 9, foot - h, 18, 3)}M${x - 10} ${foot - h - 24}L${x} ${foot - h - 36}L${x + 10} ${foot - h - 24}Z`;
  const glass = (x: number, foot: number, h: number) => `M${x - 6} ${foot - h}L${x - 9} ${foot - h - 24}H${x + 9}L${x + 6} ${foot - h}Z`;
  const posts = wide ? [l + v.beside(70, 30), r - v.beside(74, 30)] : [];
  return {
    sheets: [
      ...v.sky(40),
      // The needle of the Admiralty, and a dome.
      sheet(0.08, s("sand", "M66 196V128H98V112H104L108 36L112 112H118V128H150V196ZM236 196V142H300V196ZM240 142C240 104 296 104 296 142ZM266 112V92H270V112Z")),
      sheet(0.15, s("straw", walls(far)), s("lamp", panes(far, (lit) => lit < 0.16)), s("sand", panes(far, (lit) => lit >= 0.16))),
      sheet(0.26, s("clay", walls(near)), s("lamp", panes(near, (lit) => lit < 0.2)), s("rust", panes(near, (lit) => lit >= 0.2))),
      sheet(0.32, v.land("straw", () => 214), s("cream", glint(220, 4))),
      sheet(0.42, v.land("clay", v.hill(250, 2, 40, 5)), s("straw", glint(262, 6))),
      field(0.5, s("rust", "M-30 262V222Q172 150 374 222V262H262C258 172 86 172 82 262Z"), s("clay", "M-30 226Q172 154 374 226V219Q172 147 -30 219ZM82 262C86 172 258 172 262 262H252C246 186 98 186 92 262Z")),
      field(0.53, s("umber", Array.from({ length: 26 }, (_, i) => { const x = 10 + i * 13; const y = 222 - 36 * (1 - ((x - 172) / 202) ** 2); return box(x, y - 26, 1.8, 26); }).join("") + "M-4 193Q172 126 348 193V189Q172 122 -4 189Z")),
      field(0.54, s("dark", lamp(60, 206, 66) + lamp(286, 206, 66)), s("lamp", glass(60, 206, 66) + glass(286, 206, 66))),
      sheet(0.6, v.land("rust", v.hill(290, 2.4, 44, 7)), s("clay", glint(300, 8))),
      ...(posts.length ? [sheet(0.8, s("umber", posts.map((x) => lamp(x, 580, 380)).join("")), s("lamp", posts.map((x) => glass(x, 580, 380)).join("")))] : []),
      // The granite of the bank on this side, with its iron rail.
      sheet(0.9, s("umber", box(l - 60, rail, r - l + 120, 7) + box(l - 60, rail + 62, r - l + 120, 900) + Array.from({ length: Math.ceil((r - l) / 17) + 2 }, (_, i) => box(l - 8 + i * 17, rail, 3, 64)).join(""))),
      sheet(1, s("dark", box(l - 60, wide ? 640 : rail + 78, r - l + 120, 900) + Array.from({ length: Math.ceil((r - l) / 190) + 1 }, (_, i) => box(l + 30 + i * 190, wide ? 610 : rail + 62, 56, 60)).join(""))),
    ],
    moving: [
      { over: "mid", shapes: [s("dark", man(70, 210, 0.94) + "M58 156H82V152H77V138H63V152H58Z")], x: [-34, 58], y: [6, -18] },
      { over: "mid", shapes: [s("red", lady(196, 190, 0.92))] },
    ],
    sun: v.sun(32, [232, 104], 176),
  };
};

/** Austen: the assembly rooms on the night of the ball. One of them crosses the floor as the part is read. */
const ballroom: Draw = (v) => {
  const { l, r, t, wide } = v.f;
  const bays = Array.from({ length: Math.ceil((r - l) / 118) + 3 }, (_, i) => 113 + (Math.floor((l - 113) / 118) + i) * 118);
  const lawn = v.hill(196, 8, 110, 2);
  const pairs = (foot: number, k: number, step: number, seed: number, clear?: [number, number]) => v.along(step, seed, (x) => man(x, foot, k) + lady(x + 27 * k, foot, k) + box(x + 6 * k, foot - 43 * k, 16 * k, 4 * k), clear);
  const [left, leftFolds] = curtain(l - 6, t - 40, v.floor, wide ? Math.min(170, v.f.bl - l + 6) : 46, -1);
  const [right, rightFolds] = curtain(r + 6, t - 40, v.floor, wide ? Math.min(170, r - v.f.br + 6) : 46, 1);
  const candles = [-74, -44, -14, 14, 44, 74];
  return {
    sheets: [
      ...v.sky(30, true),
      sheet(0.1, v.land("sand", v.hill(168, 14, 130, 1))),
      sheet(0.18, v.land("straw", lawn), s("clay", v.along(70, 3, (x, random) => tree(x, lawn(x) + 6, 56 + random() * 40, random)))),
      sheet(0.32, s("sand", `${box(l - 60, t - 60, r - l + 120, v.floor - t + 80)}${bays.map((x) => arch(x, 66, 62, 150)).join("")}`, { holes: true }), s("sand", bays.map((x) => box(x + 29.5, 66, 3, 150) + box(x, 112, 62, 3) + box(x, 160, 62, 3)).join(""))),
      sheet(0.36, s("cream", bays.map((x) => `${arch(x - 7, 58, 76, 162)}${arch(x, 66, 62, 150)}`).join(""), { holes: true }), s("cream", box(l - 60, 34, r - l + 120, 7) + box(l - 60, 226, r - l + 120, 5))),
      sheet(0.42, s("clay", box(l - 60, 262, r - l + 120, 900))),
      sheet(0.44, s("clay", pairs(272, 0.86, 74, 5, [74, 262]))),
      field(0.5, s("umber", "M171 -400H173V48H171ZM98 74C98 104 246 104 246 74H240C240 96 104 96 104 74ZM128 60C128 78 216 78 216 60H211C211 72 133 72 133 60ZM166 46H178L182 92L172 104L162 92Z"), s("cream", candles.map((x) => box(172 + x - 2, Math.abs(x) > 50 ? 62 : 56, 4, 13)).join("")), s("lamp", candles.map((x) => disc(172 + x, Math.abs(x) > 50 ? 56 : 50, 4)).join(""))),
      sheet(0.62, s("rust", box(l - 60, 300, r - l + 120, 900) + pairs(312, 1.2, 108, 6, [30, 314]))),
      sheet(0.72, s("rust", left + right), s("umber", leftFolds + rightFolds)),
      sheet(0.86, s("umber", box(l - 60, wide ? 452 : 330, r - l + 120, 900))),
      sheet(1, s("dark", box(l - 60, wide ? 640 : 354, r - l + 120, 900) + (wide ? pairs(652, 3, 330, 9, [v.f.bl - 60, v.f.br + 60]) : ""))),
    ],
    moving: [
      // He stands and will not dance.
      { over: "mid", shapes: [s("dark", man(256, 300, 1.34)), s("cream", "M252 246H260L256 262Z")] },
      { over: "mid", shapes: [s("red", lady(96, 304, 1.3))], x: [-14, 96], y: [0, -6] },
    ],
    sun: v.sun(30, [232, 104], 160),
  };
};

/** Wilde: the studio with its door open on the garden. The painter writes his name across the corner of the picture as the part is read. */
const easel: Draw = (v) => {
  const { l, r, t, wide } = v.f;
  const wall = [[42, 34, 260, 210], ...(wide ? [[-300, 34, 250, 210], [394, 34, 250, 210], [-640, 34, 250, 210], [736, 34, 250, 210]] : [])];
  const lawn = v.hill(202, 6, 100, 2);
  const blossom = v.random(4);
  // Laburnum hangs down in chains.
  const chains = v.along(23, 7, (x, random) => { const long = 34 + random() * 58; return Array.from({ length: Math.round(long / 7) }, (_, i) => disc(x + Math.sin(i + x) * 1.6, 30 + i * 7, 4.6 * (1 - (i * 7) / (long * 1.5)))).join(""); });
  const [left, leftFolds] = curtain(l - 6, t - 40, v.floor, wide ? Math.min(210, v.f.bl - l + 14) : 48, -1);
  const [right, rightFolds] = curtain(r + 6, t - 40, v.floor, wide ? Math.min(210, r - v.f.br + 14) : 48, 1);
  return {
    sheets: [
      ...v.sky(30),
      sheet(0.1, v.land("sand", v.hill(162, 14, 120, 1))),
      sheet(0.2, v.land("straw", lawn), s("clay", v.along(56, 3, (x, random) => tree(x, lawn(x) + 8, 60 + random() * 50, random)))),
      sheet(0.26, s("cream", v.along(20, 8, (x) => disc(x, 214 + blossom() * 22, 3.6)))),
      sheet(0.3, s("straw", chains)),
      sheet(0.38, s("clay", `${box(l - 60, t - 60, r - l + 120, v.floor - t + 80)}${wall.map(([x, y, w, h]) => box(x, y, w, h)).join("")}`, { holes: true }), s("sand", wall.map(([x, y, w, h]) => box(x + w / 3 - 2, y, 4, h) + box(x + (w * 2) / 3 - 2, y, 4, h) + box(x, y + 54, w, 4)).join(""))),
      sheet(0.42, s("umber", box(l - 60, 244, r - l + 120, 10)), s("rust", box(l - 60, 254, r - l + 120, 900))),
      // The easel, and the young man on it at full length.
      field(0.52, s("umber", "M168 38H176V70H168ZM118 292L150 70H158L128 292ZM216 292L186 70H194L226 292ZM168 230H176V286H168Z")),
      field(0.56, s("dark", box(108, 62, 128, 172)), s("sand", box(114, 68, 116, 160)), s("clay", box(114, 188, 116, 40)), s("umber", box(100, 234, 144, 8))),
      field(0.58, s("cream", disc(178, 100, 11)), s("straw", "M166 98C164 82 192 82 190 98C186 90 172 90 166 98Z"), s("dark", "M162 216L165 150C160 132 164 116 178 114C192 116 196 132 191 150L194 216H181L178 168L175 216Z"), s("cream", "M173 114H183L178 130Z")),
      sheet(0.8, s("rust", left + right), s("umber", leftFolds + rightFolds)),
      sheet(0.72, s("rust", box(l - 60, wide ? 500 : 330, r - l + 120, 900))),
      sheet(1, s("dark", box(l - 60, wide ? 650 : 354, r - l + 120, 900))),
    ],
    moving: [
      { over: "mid", shapes: [s("red", "M120 221C120 203 126 202 124 218C130 205 134 207 132 218C136 211 141 212 138 219C146 196 150 200 145 219C151 212 156 214 160 217", { line: 3 })], scale: [0.12, 1], about: [120, 220] },
      { over: "mid", shapes: [s("dark", man(72, 312, 1.5) + "M80 256L122 226L125 231L88 268Z"), s("cream", "M121 225L134 216L125 231Z")], x: [0, 26], y: [0, -3] },
    ],
    sun: v.sun(36, [100, 100], 178),
  };
};

/** Fitzgerald: the lawn at night, the water, and one light at the end of a dock. He walks down to it as the part is read, and it burns brighter. */
const dock: Draw = (v) => {
  const { l, r, wide } = v.f;
  const water = (y: number, seed: number) => v.hill(y, 1.8, 46, seed);
  const glint = (y: number, seed: number) => v.along(120, seed, (x, random) => { const w = 24 + random() * 64; const at = y + random() * 18; return `M${x} ${at}q${w / 2} -2 ${w} 0q${-w / 2} 2 ${-w} 0Z`; }, [146, 198]);
  // White palaces along the other shore.
  const palaces = (random: () => number, x: number) => { const w = 34 + random() * 30; const h = 12 + random() * 10; return { wall: box(x, 176 - h, w, h) + `M${x - 3} ${176 - h}L${x + 6} ${168 - h}H${x + w - 6}L${x + w + 3} ${176 - h}Z` + box(x + w * 0.3, 160 - h, 4, 10), lit: [0.18, 0.44, 0.7].map((at) => box(x + w * at, 176 - h + 4, 3, 4.4)).join("") }; };
  const random = v.random(2);
  const shore = Array.from({ length: Math.ceil((r - l) / 92) + 1 }, (_, i) => palaces(random, l + i * 92 + random() * 26));
  const lawn = v.hill(wide ? 370 : 300, 8, 130, 7, 60);
  return {
    sheets: [
      ...v.sky(40),
      sheet(0.1, v.land("sand", v.hill(158, 8, 150, 1, 24)), s("sand", v.along(38, 5, (x, rnd) => tree(x, 172, 26 + rnd() * 24, rnd)))),
      sheet(0.16, s("cream", shore.map((p) => p.wall).join("")), s("lamp", shore.map((p) => p.lit).join("")), v.land("straw", () => 176)),
      sheet(0.24, v.land("straw", water(184, 3)), s("cream", glint(190, 4))),
      sheet(0.34, v.land("clay", water(212, 5)), s("straw", glint(218, 6))),
      sheet(0.44, v.land("clay", water(240, 8)), s("straw", glint(246, 9))),
      // Their dock, on the far side.
      field(0.3, s("umber", "M150 186H196V190H150ZM154 190H157V200H154ZM170 190H173V200H170ZM188 190H191V200H188ZM171 150H174V186H171Z")),
      // His own.
      field(0.5, s("umber", "M150 236H194L226 322H118Z"), s("rust", [244, 254, 266, 280, 296].map((y, i) => box(149 - (y - 236) * 0.36, y, 46 + (y - 236) * 0.72, 1.6 + i * 0.4)).join("")), s("dark", box(143, 222, 5, 46) + box(196, 222, 5, 46) + box(124, 250, 7, 66) + box(213, 250, 7, 66))),
      sheet(0.6, v.land("rust", lawn), s("umber", v.along(84, 10, (x) => disc(x, lawn(x) - 8, 22) + box(x - 2, lawn(x) - 6, 4, 20), [84, 260]))),
      sheet(0.8, s("umber", v.sides(9, (x, foot, h, _, rnd) => tree(x, foot, h, rnd), { tall: 450, step: 150, foot: 570 }))),
      ...v.fore("grass"),
    ],
    moving: [
      { over: "mid", shapes: [s("red", "M164 200H181L179 203H166ZM166 209H179L177 212H168ZM163 219H182L180 222H165ZM167 229H178L176 232H169Z")], scaleY: [0.4, 1], about: [172, 198] },
      { over: "mid", shapes: [s("red", disc(172.5, 144, 9)), s("lamp", disc(172.5, 144, 4))], scale: [0.7, 1.5], about: [172.5, 144] },
      // His arms are held out to the dark water.
      { over: "mid", shapes: [s("dark", man(172, 326, 1.3) + "M160 284L140 252L145 249L170 276ZM184 284L204 252L199 249L174 276Z")], y: [-12, -60], scale: [1, 0.62], about: [172, 326] },
    ],
    sun: v.sun(30, [250, 92], 150),
  };
};

/** Shelley: the room at the top of the house, and the candle nearly burnt out. It burns down as the part is read. */
const attic: Draw = (v) => {
  const { l, r, t, wide } = v.f;
  const random = v.random(2);
  const roofs = Array.from({ length: Math.ceil((r - l) / 50) + 2 }, (_, i) => { const x = l - 20 + i * 50 + random() * 12; const w = 40 + random() * 16; const h = 40 + random() * 40; return `M${x} 240V${216 - h * 0.4}L${x + w / 2} ${200 - h}L${x + w} ${216 - h * 0.4}V240Z`; }).join("");
  const wall = [[54, 40, 236, 176], ...(wide ? [[-320, 40, 236, 176], [428, 40, 236, 176], [-694, 40, 236, 176], [802, 40, 236, 176]] : [])];
  const flask = (x: number, foot: number, k: number) => `M${x - 4 * k} ${foot - 44 * k}H${x + 4 * k}V${foot - 26 * k}C${x + 20 * k} ${foot - 20 * k} ${x + 18 * k} ${foot} ${x + 8 * k} ${foot}H${x - 8 * k}C${x - 18 * k} ${foot} ${x - 20 * k} ${foot - 20 * k} ${x - 4 * k} ${foot - 26 * k}Z`;
  const jar = (x: number, foot: number, k: number) => box(x - 9 * k, foot - 34 * k, 18 * k, 34 * k) + box(x - 11 * k, foot - 40 * k, 22 * k, 5 * k);
  const shelves = wide ? v.sides(5, (x, foot, h, side) => [0, 1, 2].map((i) => { const y = foot - h * 0.66 + i * 96; const at = x - (side < 0 ? 40 : 90); return box(at, y, 130, 8) + jar(at + 18, y, 1.2) + flask(at + 58, y, 1.2) + jar(at + 100, y, 0.9); }).join(""), { step: 170, tall: 470 }) : "";
  return {
    sheets: [
      ...v.sky(40, true),
      sheet(0.1, s("straw", "M196 240V120L206 60L216 120V240Z" + "M96 240V136L102 96L108 136V240Z"), v.land("sand", () => 206)),
      sheet(0.18, s("clay", roofs)),
      sheet(0.24, s("cream", v.along(15, 6, (x, rnd) => { const y = 34 + rnd() * 150; return `M${x} ${y}L${x - 5} ${y + 19}L${x - 3.6} ${y + 19}L${x + 1.4} ${y}Z`; }))),
      sheet(0.36, s("rust", `${box(l - 60, t - 60, r - l + 120, v.floor - t + 80)}${wall.map(([x, y, w, h]) => `M${x} ${y + h}V${y + 60}L${x + 60} ${y}H${x + w - 60}L${x + w} ${y + 60}V${y + h}Z`).join("")}`, { holes: true }), s("rust", wall.map(([x, y, w, h]) => [1, 2, 3].map((i) => box(x + (w * i) / 4 - 2, y, 4, h)).join("") + box(x, y + 58, w, 4) + box(x, y + 116, w, 4)).join(""))),
      sheet(0.46, s("umber", box(l - 60, 262, r - l + 120, 900))),
      // What lies on the table has a sheet over it.
      field(0.54, s("dark", "M44 236H306V246H44ZM60 246H70V312H60ZM280 246H290V312H280Z"), s("cream", "M66 236C66 214 78 204 92 206C104 208 108 216 118 214C140 200 176 200 200 210C226 214 244 212 262 208C274 206 280 214 282 236V262L272 252L258 266L240 252L222 264L204 252L184 266L164 252L144 264L124 252L104 264L86 252L66 262Z"), s("sand", "M118 216C126 226 132 232 134 238H128C126 230 122 224 118 216ZM200 212C204 222 210 230 214 238H207C204 230 202 222 200 212Z")),
      field(0.58, s("clay", flask(318, 236, 0.9)), s("dark", box(300, 236, 60, 8) + box(304, 244, 6, 70) + box(350, 244, 6, 70))),
      sheet(0.72, s("umber", box(l - 60, wide ? 470 : 326, r - l + 120, 900))),
      ...(shelves ? [sheet(0.8, s("umber", shelves))] : []),
      sheet(1, s("dark", box(l - 60, wide ? 640 : 350, r - l + 120, 900) + v.along(150, 8, (x, rnd) => (rnd() > 0.5 ? flask(x, wide ? 642 : 352, wide ? 1.8 : 0.8) : jar(x, wide ? 642 : 352, wide ? 1.6 : 0.7))))),
    ],
    moving: [
      { over: "mid", shapes: [s("dark", "M20 236H56V230H44V224H32V230H20Z" + box(6, 236, 44, 10) + box(12, 246, 6, 66))] },
      { over: "mid", shapes: [s("cream", box(33, 158, 10, 68))], scaleY: [1, 0.24], about: [38, 226] },
      { over: "mid", shapes: [s("red", "M38 122C48 136 48 152 38 156C28 152 28 136 38 122Z"), s("lamp", "M38 138C42 144 42 151 38 153C34 151 34 144 38 138Z")], y: [0, 51] },
    ],
    sun: v.sun(28, [214, 92], 170),
  };
};

const PLACES: Record<string, Draw> = {
  "william-james-habit": path,
  "adam-smith-division-of-labour": pins,
  "premchand-sahitya-ka-uddeshya": torch,
  "seneca-shortness-of-life": hourglass,
  "emerson-self-reliance": ironString,
  "tagore-nationalism": river,
  "thoreau-walden": pond,
  "wollstonecraft-rights-of-woman": cage,
  "mill-on-liberty": minusOne,
  "marcus-aurelius-meditations": citadel,
  "gandhi-hind-swaraj": charkha,
  "franklin-autobiography": press,
  "bacon-essays": pillars,
  "dostoevsky-white-nights": canal,
  "austen-pride-and-prejudice": ballroom,
  "wilde-dorian-gray": easel,
  "fitzgerald-great-gatsby": dock,
  "shelley-frankenstein": attic,
};

/** The place a book is about, as it stands at one moment. A chapter the reader brought gets the plain one. */
export function sceneOf(bookId: string, frame: Frame, moment: Moment): Scene {
  const scene = (PLACES[bookId] ?? plain)(new View(frame, moment));
  return { ...scene, sheets: [...scene.sheets, ...findsOf(bookId, moment.at)] };
}
export const SCENES = [...Object.keys(PLACES), "your-own"];
