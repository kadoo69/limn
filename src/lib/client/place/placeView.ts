import s from "@/components/Place.module.css";
import { lampStore } from "@/lib/client/lamp";
import { Bakery, type Baked } from "./bake";
import { frameOf, momentOf, TWO_PAGES, type Frame } from "./frame";
import { airOf, LIGHTS, toneOf, type Light } from "./light";
import { fieldMatrix, GROUPS } from "./paint";
import { sceneOf, type Moving, type Shape } from "./scenes";

type State = "below" | "beside" | "here" | "past" | "gone";
/** All the sheets of one moment. */
interface Stand { at: number; el: HTMLElement; boxes: HTMLElement[]; canvases: (HTMLCanvasElement | null)[][]; skies: HTMLElement[]; alive: boolean; lamp: boolean; first?: Promise<void> }

/** As long as the slowest sheet takes to come to rest, in Place.module.css. */
const RESTS_MS = 1500;

const make = (className: string, into?: Element) => {
  const el = document.createElement("div");
  el.className = className;
  into?.append(el);
  return el;
};

/** The place around the book. One stand of sheets for the part that is open, and the next one waiting out of sight. */
export class PlaceView {
  private readonly bakery = new Bakery();
  private here: Stand | null = null;
  private next: Stand | null = null;
  private frame: Frame | null = null;
  private pageWidth = 0;
  /** The same place in the other light, drawn as soon as a hand comes near the lamp. */
  private other: { of: Stand; lights: Map<Light, Baked> } | null = null;
  private open = false;
  private timer = 0;

  constructor(private readonly root: HTMLElement, private readonly bookId: string, private readonly last: number) {}

  /** Draws the first light of a part before anybody asks for it. */
  prepare(at: number) {
    this.measure();
    if (!this.frame || this.next?.at === at || this.here?.at === at) return;
    this.drop(this.next);
    this.next = this.build(at, this.open ? "beside" : "below");
    const next = this.next;
    next.first = this.light(next, 0, false, !this.open);
    void next.first.then(() => {
      // Shown once, too faint to be seen, so the pictures are already where the screen needs them when the page turns.
      if (this.next === next && next.alive) next.el.animate([{ opacity: 0.004 }, { opacity: 0.004 }], 90);
    });
  }

  async show(at: number) {
    const was = this.here;
    if (was?.at === at && was.alive) return;
    this.prepare(at);
    this.open = true;
    const now = this.next;
    if (!now) return;
    this.here = now;
    this.next = null;
    // Drawn long ago as a rule. If not, the old place stays until this one can take over.
    if (now.el.dataset.lit === undefined) await (was ? this.light(now, 0, true) : now.first);
    if (!now.alive || this.here !== now || now.el.dataset.lit === undefined) return;
    void now.el.offsetWidth;
    now.el.dataset.state = "here";
    if (was) {
      was.el.dataset.state = "past";
      was.alive = false;
      setTimeout(() => this.clear(was), RESTS_MS);
    }
    // The later lights are not seen on the first lines, so they keep out of the way until everything has come to rest.
    const calm = this.order()[0] === 0;
    if (calm) await new Promise((rested) => setTimeout(rested, RESTS_MS));
    await this.light(now, 1, true, !calm);
    await this.light(now, 2, true, !calm);
    if (this.here === now && at < this.last && this.frame?.wide) this.prepare(at + 1);
  }

  /** The page is about to jump to its first line. The place keeps the light it has until the new one has come. */
  hold = () => {
    const moving = [...(this.here?.el.querySelectorAll<HTMLElement>("[data-follows]") ?? [])].map((el) => {
      const { opacity, transform } = getComputedStyle(el);
      return { el, now: { animation: "none", opacity, transform } };
    });
    for (const { el, now } of moving) Object.assign(el.style, now);
    // Once the evening has covered everything there is no need to draw the day under it.
    for (const lights of this.here?.canvases ?? []) {
      const covered = lights.findLastIndex((canvas) => canvas?.style.opacity === "1");
      lights.forEach((canvas, i) => canvas && i < covered && (canvas.style.display = "none"));
    }
  };

  /** The page jumps to its first line, but the place stays. Its light goes there without a jump. */
  ease = () => {
    const was = [...(this.here?.el.querySelectorAll<HTMLElement>("[data-follows]") ?? [])].map((el) => {
      const { opacity, transform } = getComputedStyle(el);
      return { el, opacity, transform };
    });
    // Only where it starts is said. Where it ends is whatever the scroll makes of it by then.
    requestAnimationFrame(() => was.forEach(({ el, opacity, transform }) => el.animate([{ opacity, transform, offset: 0 }], { duration: 1100, easing: "cubic-bezier(0.4, 0, 0.2, 1)" })));
  };

  leave() {
    const { here } = this;
    this.open = false;
    if (!here) return;
    this.here = null;
    here.alive = false;
    here.el.dataset.state = "gone";
    setTimeout(() => this.clear(here), RESTS_MS);
    this.drop(this.next);
    this.next = null;
  }

  deep(share: number) {
    this.root.style.setProperty("--deep", String(share));
    this.root.toggleAttribute("data-lower", share > 0);
  }

  /** A hand is on its way to the lamp. */
  async lampSoon() {
    const { here } = this;
    if (!here || !this.frame?.wide || this.other?.of === here) return;
    const other = { of: here, lights: new Map<Light, Baked>() };
    this.other = other;
    for (const light of this.order()) {
      const baked = await this.bakery.bake(this.job(here, light, !here.lamp), () => this.other === other, true);
      if (baked && this.other === other) other.lights.set(light, baked);
      else baked?.forEach((picture) => picture.close());
    }
  }

  /** Daylight and lamplight change places. */
  relight() {
    const { here, other } = this;
    const waiting = this.next?.at;
    this.drop(this.next);
    this.next = null;
    this.other = null;
    const unused = new Set<Baked>(other?.lights.values());
    if (here && here.lamp !== lampStore.get()) {
      here.lamp = lampStore.get();
      this.dress(here);
      for (const light of this.order()) {
        const ready = other?.of === here ? other.lights.get(light) : undefined;
        if (ready) {
          unused.delete(ready);
          this.lay(here, light, ready);
        } else void this.light(here, light, true);
      }
    }
    for (const baked of unused) baked.forEach((picture) => picture.close());
    if (waiting !== undefined && this.frame?.wide) this.prepare(waiting);
  }

  /** The window or the print has another size. */
  resize = () => {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      const before = this.frame;
      this.measure();
      const now = this.frame;
      if (!now || !before || now === before) return;
      const waiting = this.next?.at;
      this.drop(this.next);
      this.next = null;
      this.dropOther();
      if (this.here) {
        this.dress(this.here);
        for (const light of this.order().reverse()) void this.light(this.here, light, true);
      }
      if (waiting !== undefined && now.wide) this.prepare(waiting);
    }, 220);
  };

  close() {
    clearTimeout(this.timer);
    this.drop(this.here);
    this.drop(this.next);
    this.dropOther();
    this.here = this.next = null;
    this.bakery.close();
    this.root.replaceChildren();
  }

  /** The light that is on the page now comes first. */
  private order(): Light[] {
    const all = document.documentElement.scrollHeight - window.innerHeight;
    const through = all > 0 ? window.scrollY / all : 0.5;
    return through < 0.2 ? [0, 1, 2] : through < 0.7 ? [1, 2, 0] : [2, 1, 0];
  }

  private measure() {
    const reader = this.root.closest(".reader");
    const { width, height } = this.root.getBoundingClientRect();
    if (!reader || width === 0) return;
    const page = parseFloat(getComputedStyle(reader).getPropertyValue("--page-width")) || 718;
    const maxDpr = width < TWO_PAGES ? 1.5 : 2;
    const now = frameOf(width, height, page, Math.min(maxDpr, window.devicePixelRatio || 1));
    const prev = this.frame;
    // Ignore address-bar height changes on touch screens; rotation and text size still re-bake.
    if (
      prev &&
      window.matchMedia("(pointer: coarse)").matches &&
      Math.abs(now.w - prev.w) < 1 &&
      now.dpr === prev.dpr &&
      page === this.pageWidth &&
      (now.w >= now.h) === (prev.w >= prev.h) &&
      Math.abs(now.h - prev.h) < 160
    ) return;
    // The same window keeps the same frame, because a picture on its way is thrown out when the frame is another one.
    if (JSON.stringify(now) !== JSON.stringify(prev)) {
      this.frame = now;
      this.pageWidth = page;
    }
  }

  private clear(stand: Stand) {
    for (const lights of stand.canvases) {
      for (const canvas of lights) {
        if (!canvas) continue;
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    stand.el.remove();
  }

  private drop(stand: Stand | null) {
    if (!stand) return;
    stand.alive = false;
    this.clear(stand);
  }

  private dropOther() {
    if (!this.other) return;
    for (const baked of this.other.lights.values()) baked.forEach((picture) => picture.close());
    this.other = null;
  }

  private job(stand: Stand, light: Light, lamp = stand.lamp, quick = true) {
    return { bookId: this.bookId, moment: momentOf(stand.at), frame: this.frame as Frame, light, lamp, quick };
  }

  private async light(stand: Stand, light: Light, soon: boolean, quick = true) {
    const { lamp } = stand;
    const { frame } = this;
    const baked = await this.bakery.bake(this.job(stand, light, lamp, quick), () => stand.alive && stand.lamp === lamp && this.frame === frame, soon);
    if (baked && stand.alive && stand.lamp === lamp) this.lay(stand, light, baked);
    else baked?.forEach((picture) => picture.close());
  }

  private lay(stand: Stand, light: Light, baked: Baked) {
    baked.forEach((picture, i) => {
      let canvas = stand.canvases[i][light];
      if (!canvas) {
        canvas = document.createElement("canvas");
        canvas.className = s[`light${light}`];
        if (light === 1 || light === 2) canvas.dataset.follows = "";
        // Keep light0 below light1 below light2 so the crossfade order matches the scroll animation.
        const after = stand.canvases[i].slice(light + 1).find((one) => one !== null) ?? stand.boxes[i].querySelector(`.${s.field}`);
        stand.boxes[i].insertBefore(canvas, after);
        stand.canvases[i][light] = canvas;
      }
      canvas.width = picture.width;
      canvas.height = picture.height;
      const bitmapCtx = canvas.getContext("bitmaprenderer");
      if (bitmapCtx) {
        bitmapCtx.transferFromImageBitmap(picture);
      } else {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(picture, 0, 0);
        }
        picture.close();
      }
    });
    stand.el.dataset.lit = "";
  }

  private build(at: number, state: State): Stand {
    const el = make(s.set);
    el.dataset.state = state;
    const skies = LIGHTS.map((light) => make(`${s.sky} ${s[`light${light}`]}`, el));
    make(s.disc, make(s.climb, make(s.sun, el)));
    const boxes: HTMLElement[] = [];
    const canvases = GROUPS.map((group) => {
      const box = make(`${s.group} ${s[group]}`, el);
      boxes.push(box);
      make(s.field, box);
      return LIGHTS.map(() => null as HTMLCanvasElement | null);
    });
    // The top of the window is only air, whatever stands behind it, so the bar is easy to read until it stands on its own strip.
    skies.push(make(s.veil, el));
    for (const one of el.querySelectorAll<HTMLElement>(`.${s.veil}, .${s.light1}, .${s.light2}, .${s.sun}, .${s.climb}`)) one.dataset.follows = "";
    const stand: Stand = { at, el, boxes, canvases, skies, alive: true, lamp: lampStore.get() };
    this.dress(stand);
    this.root.append(el);
    return stand;
  }

  /** The sky, the sun and the things that move. They are drawn by the browser, so they are there at once. */
  private dress(stand: Stand) {
    const { frame } = this;
    if (!frame) return;
    const moment = momentOf(stand.at);
    const { sun, moving } = sceneOf(this.bookId, frame, moment);
    const horizon = Math.round(frame.oy + 214 * frame.u);
    stand.skies.forEach((sky, i) => {
      const [top, middle, low] = airOf((i % LIGHTS.length) as Light, stand.lamp).sky;
      if (i === LIGHTS.length) return void (sky.style.background = `linear-gradient(${top}, ${top}e0 34%, ${top}70 66%, ${top}00)`);
      sky.style.background = `linear-gradient(${top}, ${middle} ${Math.round(horizon * 0.56)}px, ${low} ${horizon}px)`;
    });
    const { style } = stand.el;
    sun.way.forEach(([x, y], i) => {
      style.setProperty(`--x${i}`, `${(frame.ox + x * frame.u).toFixed(1)}px`);
      style.setProperty(`--y${i}`, `${(frame.oy + y * frame.u).toFixed(1)}px`);
    });
    style.setProperty("--r", `${(sun.r * frame.u).toFixed(1)}px`);
    style.setProperty("--disc", airOf(1, stand.lamp).disc);
    style.setProperty("--disc-low", airOf(2, stand.lamp).disc);
    const disc = stand.el.querySelector(`.${s.disc}`);
    if (disc) disc.innerHTML = `<i></i><i class="${s.light2}" data-follows></i>`;
    const matrix = fieldMatrix(frame, moment).map((v) => v.toFixed(4)).join();
    stand.el.querySelectorAll<HTMLElement>(`.${s.field}`).forEach((field, i) => {
      field.style.transform = `matrix(${matrix})`;
      field.innerHTML = moving.filter((one) => one.over === GROUPS[i]).map((one) => piece(one, stand.lamp)).join("");
    });
  }
}

const drawn = (shapes: Shape[], tone: (shape: Shape) => string) =>
  shapes.map((shape) => `<path d="${shape.d}" ${shape.line ? `fill="none" stroke="${tone(shape)}" stroke-width="${shape.line}" stroke-linecap="round" stroke-linejoin="round"` : `fill="${tone(shape)}"`}/>`).join("");

/** One moving piece, by day and by evening, with the shadow it throws drawn under it. */
function piece({ shapes, x = [0, 0], y = [0, 0], scale = [1, 1], scaleY, turn = [0, 0], about = [0, 0], over }: Moving, lamp: boolean): string {
  const near = over === "far" ? 0.38 : 0.6;
  const at = (share: number) => {
    const v = ([from, to]: [number, number]) => (from + (to - from) * share).toFixed(3);
    return `translate(${v(x)}px, ${v(y)}px) rotate(${v(turn)}deg) scale(${v(scale)}, ${v(scaleY ?? scale)})`;
  };
  const face = (light: Light) => {
    const air = airOf(light, lamp);
    const under = `<g transform="translate(-1.4 2)" opacity="0.2">${drawn(shapes, () => `rgb(${air.shadow})`)}</g>`;
    return `<svg viewBox="0 0 344 360" ${light === 2 ? `class="${s.light2}" data-follows` : ""}>${under}${drawn(shapes, (shape) => toneOf(shape.ink, near, air))}</svg>`;
  };
  return `<div class="${s.piece}" data-follows style="transform-origin:${about[0]}px ${about[1]}px;--from:${at(0)};--half:${at(0.5)};--to:${at(1)}">${face(1)}${face(2)}</div>`;
}