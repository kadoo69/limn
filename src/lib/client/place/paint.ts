import type { Frame, Moment } from "./frame";
import { airOf, mix, toneOf, type Air, type Light } from "./light";
import { GROUND, sceneOf, type Sheet } from "./scenes";

/** quick: somebody is waiting for it, on a page that lies still. */
export interface Job { bookId: string; moment: Moment; frame: Frame; light: Light; lamp: boolean; quick: boolean }
/** The sheets are put together in three groups, so the near ones can move apart from the far ones. */
export const GROUPS = ["far", "mid", "near"] as const;
export type Pictures<T> = Record<(typeof GROUPS)[number], T>;
type Canvas = OffscreenCanvas | HTMLCanvasElement;
type Context = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

export const groupOf = (near: number): (typeof GROUPS)[number] => (near < 0.37 ? "far" : near < 0.65 ? "mid" : "near");
/** The most device pixels a picture is worth. Far and near sheets are softer to the eye than the thing in the middle, and while a page turns two whole places are on the screen. */
const SHARP = { far: 1.2, mid: 1.6, near: 1.2 };

/** Where the field lies in a moment: turned round, nearer or further, and a few steps along. */
export function fieldMatrix(f: Frame, m: Moment): [number, number, number, number, number, number] {
  const k = f.u * m.zoom;
  const turn = m.flip ? -1 : 1;
  return [k * turn, 0, 0, k, f.ox + (172 + m.dx) * f.u - 172 * k * turn, f.oy + (GROUND + m.dy) * f.u - GROUND * k];
}

function speckle(make: (w: number, h: number) => Canvas): Canvas | null {
  const size = 192;
  const grain = make(size, size);
  const c = grain.getContext("2d") as Context | null;
  if (!c) return null;
  const image = c.createImageData(size, size);
  let seed = 7;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const v = seed / 2147483647;
    image.data[i] = v > 0.5 ? 255 : 60;
    image.data[i + 1] = v > 0.5 ? 246 : 30;
    image.data[i + 2] = v > 0.5 ? 232 : 14;
    image.data[i + 3] = Math.abs(v - 0.5) * 26;
  }
  c.putImageData(image, 0, 0);
  return grain;
}

/** Draws the whole place, sheet by sheet from the back, and stops for breath after each one. */
export function* paint(job: Job, make: (w: number, h: number) => Canvas): Generator<void, Pictures<Canvas>> {
  const { frame: f, moment } = job;
  const air = airOf(job.light, job.lamp);
  const { sheets, sun } = sceneOf(job.bookId, f, moment);
  const [sunX, sunY] = sun.way[job.light];
  const grain = speckle(make);
  const out = {} as Pictures<Canvas>;
  const order = [...sheets].sort((a, b) => a.near - b.near);
  // The graphics chip is ten times as quick, but it also moves the page. Whatever is drawn ahead while somebody reads is left to the processor.
  const quietly = { willReadFrequently: !job.quick };
  let one: Canvas | null = null;
  let t: Context | null = null;
  try {
    for (const group of GROUPS) {
      const k = Math.min(f.dpr, SHARP[group]);
      const [w, h] = [Math.max(1, Math.round(f.w * k)), Math.max(1, Math.round(f.h * k))];
      const page = make(w, h);
      if (!one) {
        one = make(w, h);
        t = one.getContext("2d", quietly) as Context | null;
      } else if (one.width !== w || one.height !== h) {
        one.width = w;
        one.height = h;
      }
      const c = page.getContext("2d", quietly) as Context | null;
      if (!c || !t) throw new Error("2d context unavailable");
      out[group] = page;
      for (const sheet of order) {
        if (groupOf(sheet.near) !== group) continue;
        t.globalCompositeOperation = "source-over";
        cutSheet(t, sheet, f, moment, air, k, w, h);
        // The light falls from the sun and fades down the sheet, so no paper is one flat colour.
        t.globalCompositeOperation = "source-atop";
        const [sx, sy] = [(f.ox + sunX * f.u) * k, (f.oy + sunY * f.u) * k];
        const shine = t.createRadialGradient(sx, sy, 0, sx, sy, Math.max(w, h) * 0.62);
        const lit = air.bright * (1 - sheet.near * 0.72);
        for (const [at, share] of [[0, 1], [0.18, 0.62], [0.45, 0.22], [1, 0]]) shine.addColorStop(at, `rgba(${air.shine},${(lit * share).toFixed(3)})`);
        t.fillStyle = shine;
        t.fillRect(0, 0, w, h);
        const fall = t.createLinearGradient(0, (f.oy + 100 * f.u) * k, 0, h);
        fall.addColorStop(0, `rgba(${air.shadow},0)`);
        fall.addColorStop(1, `rgba(${air.shadow},${(0.1 + sheet.near * 0.24).toFixed(3)})`);
        t.fillStyle = fall;
        t.fillRect(0, 0, w, h);
        const pattern = grain ? t.createPattern(grain, "repeat") : null;
        if (pattern) {
          t.fillStyle = pattern;
          t.fillRect(0, 0, w, h);
        }
        t.globalCompositeOperation = "source-over";
        // Two shadows on whatever lies behind: a wide soft one, and a thin one that shows the edge was cut.
        const deep = 0.16 + sheet.near * 0.24;
        c.shadowColor = `rgba(${air.shadow},${deep.toFixed(3)})`;
        c.shadowBlur = (5 + sheet.near * 26) * f.u * k;
        c.shadowOffsetX = -(1 + sheet.near * 5) * f.u * k;
        c.shadowOffsetY = (1 + sheet.near * 3) * f.u * k;
        c.drawImage(one, 0, 0);
        c.shadowColor = `rgba(${air.shadow},${(deep * 1.2).toFixed(3)})`;
        c.shadowBlur = 1.6 * k;
        c.shadowOffsetX = -0.4 * k;
        c.shadowOffsetY = 0.5 * k;
        c.drawImage(one, 0, 0);
        c.shadowColor = "transparent";
        yield;
      }
    }
    return out;
  } finally {
    if (one) { one.width = 0; one.height = 0; }
    if (grain) { grain.width = 0; grain.height = 0; }
  }
}

function cutSheet(t: Context, sheet: Sheet, f: Frame, moment: Moment, air: Air, k: number, w: number, h: number) {
  t.setTransform(1, 0, 0, 1, 0, 0);
  t.clearRect(0, 0, w, h);
  const place = sheet.field ? fieldMatrix(f, moment) : [f.u, 0, 0, f.u, f.ox, f.oy];
  const [a, b, c, d, e, g] = place.map((v) => v * k);
  const cuts = sheet.shapes.filter((shape) => shape.d).map((shape) => ({ ...shape, path: new Path2D(shape.d), tone: toneOf(shape.ink, sheet.near, air, moment.mist) }));
  // First the thickness of the paper, a lighter rim along every upper edge, and then its face over it.
  for (const rim of [true, false]) {
    t.setTransform(a, b, c, d, e, rim ? g - 0.9 * k : g);
    for (const { path, tone, line, holes } of cuts) {
      const colour = rim ? mix(tone, air.sky[2], 0.42) : tone;
      if (line) {
        t.lineWidth = line;
        t.lineCap = t.lineJoin = "round";
        t.strokeStyle = colour;
        t.stroke(path);
      } else {
        t.fillStyle = colour;
        t.fill(path, holes ? "evenodd" : "nonzero");
      }
    }
  }
  t.setTransform(1, 0, 0, 1, 0, 0);
}
