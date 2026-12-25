import { between, LEAST, placeWords, poolOf, restAt, type Pool, type Room, type Side } from "./geometry";

/** How large the clear middle is as it is drawn in Tour.module.css. */
const DRAWN = 16;
const GLIDE_MS = 640;
const FADE_MS = 200;
const EDGE = 20;

const soft = (p: number) => 1 - (1 - p) ** 3;
const inOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);
const part = (now: number, from: number, span: number) => Math.max(0, Math.min(1, (now - from) / span));
const spanOf = (way: number) => Math.min(1_150, 440 + Math.abs(way) * 0.3);
const scrollTo = (top: number) => window.scrollTo({ top, behavior: "instant" });

export interface Parts { /** Two, so that one can fade into the other where nothing may move. */ lights: HTMLElement[]; words: HTMLElement; /** Catches presses beside the control. */ around: HTMLElement; /** As high as the safe areas are, to measure them. */ safe: HTMLElement }

/** The lamp somebody carries through the page. It brings a control into view, goes there, and stays on it whatever the page does. */
export class Lantern {
  private frame = 0;
  private control: Element | null = null;
  private pool: Pool | null = null;
  private glide = { from: null as Pool | null, start: 0 };
  private scroll: { from: number; start: number; span: number; rest: number } | null = null;
  private side: Side | null = null;
  private onArrive: (() => void) | null = null;
  private drawn = "";
  private lost = 0;

  constructor(private parts: Parts, private still: boolean, private onLost: () => void) {
    this.frame = requestAnimationFrame(this.draw);
  }

  /** Goes to a control. onArrive: the light is nearly there, and the words can come. */
  to(control: Element, onArrive: () => void) {
    const now = performance.now();
    const room = this.room();
    const box = control.getBoundingClientRect();
    const rest = restAt(box, this.parts.words.offsetHeight, room);
    this.control = control;
    this.side = null;
    this.onArrive = onArrive;
    this.lost = 0;
    this.parts.around.style.clipPath = "";
    if (this.still) {
      if (rest !== null) scrollTo(window.scrollY + box.top - rest);
      this.parts.lights.reverse();
      const [on, off] = this.parts.lights;
      on.style.opacity = "1";
      off.style.opacity = "0";
      this.scroll = null;
      this.drawn = "";
      this.glide = { from: null, start: now - GLIDE_MS + FADE_MS };
      return;
    }
    const span = rest === null ? 0 : spanOf(box.top - rest);
    this.scroll = rest === null ? null : { from: window.scrollY, start: now, span, rest };
    // The page moves first, and the light comes to where the control will stand.
    this.glide = { from: this.pool ?? { x: innerWidth / 2, y: innerHeight / 2, rx: innerWidth * 1.2, ry: innerHeight * 1.2 }, start: now + span * 0.55 };
  }

  /** The reader moves the page, so it is theirs. */
  letGo = () => { this.scroll = null; };

  end() {
    cancelAnimationFrame(this.frame);
  }

  private room(): Room {
    const safe = getComputedStyle(this.parts.safe);
    const [top, right, bottom, left] = [safe.paddingTop, safe.paddingRight, safe.paddingBottom, safe.paddingLeft].map(parseFloat);
    const bar = document.querySelector(".reader > .bar")?.getBoundingClientRect();
    // The words of a control in the bar may stand right under it, and nothing else goes behind the bar.
    const under = bar && !this.control?.closest(".bar") ? bar.bottom : 0;
    const high = window.visualViewport?.height ?? innerHeight;
    return { left: EDGE + left, right: document.documentElement.clientWidth - EDGE - right, top: Math.max(top, under) + 12, bottom: high - bottom - EDGE };
  }

  private draw = (now: number) => {
    this.frame = requestAnimationFrame(this.draw);
    const { control, scroll } = this;
    if (!control) return;
    let box = control.getBoundingClientRect();
    if (!control.isConnected || box.width === 0) {
      this.lost ||= now;
      if (now - this.lost > 400) { this.control = null; this.onLost(); }
      return;
    }
    this.lost = 0;
    if (scroll) {
      const p = part(now, scroll.start, scroll.span);
      // What is further down is laid out only when it comes near, so the way there is measured again in every frame.
      const aim = window.scrollY + box.top - scroll.rest;
      scrollTo(scroll.from + (Math.max(0, aim) - scroll.from) * inOut(p));
      if (p === 1) this.scroll = null;
      box = control.getBoundingClientRect();
    }
    const { from, start } = this.glide;
    const p = part(now, start, GLIDE_MS);
    const room = this.room();
    const lit = poolOf(box, { left: 0, top: 0, right: innerWidth, bottom: innerHeight });
    this.pool = from ? between(from, lit, soft(p)) : lit;
    const words = { width: this.parts.words.offsetWidth, height: this.parts.words.offsetHeight };
    const key = [this.pool.x, this.pool.y, this.pool.rx, this.pool.ry, words.width, words.height, room.bottom, room.right, p > 0.55].map((n) => (typeof n === "number" ? n.toFixed(1) : n)).join();
    if (key === this.drawn) return;
    this.drawn = key;
    this.shine(this.pool);
    if (p < 0.55 || this.scroll) return;
    const at = placeWords(box, words, room, this.side);
    this.side = at.side;
    this.parts.words.style.transform = `translate3d(${at.left}px, ${at.top}px, 0)`;
    const [l, t, r, b] = [box.left - 6, box.top - 6, box.right + 6, box.bottom + 6].map(Math.round);
    this.parts.around.style.clipPath = `path(evenodd, "M-99 -99H9999V9999H-99Z M${l} ${t}H${r}V${b}H${l}Z")`;
    this.onArrive?.();
    this.onArrive = null;
  };

  private shine({ x, y, rx, ry }: Pool) {
    const [light] = this.parts.lights;
    const half = light.offsetWidth / 2;
    const [w, h] = [Math.max(rx, LEAST) / DRAWN, Math.max(ry, LEAST) / DRAWN];
    light.style.transform = `translate3d(${(x - half).toFixed(1)}px, ${(y - half).toFixed(1)}px, 0) scale(${w.toFixed(3)}, ${h.toFixed(3)})`;
  }
}

/** Brings the reader back to where they were. Any touch of the page ends it. */
export function wayBack(to: number, still: boolean, done: () => void) {
  const from = window.scrollY;
  if (still || Math.abs(to - from) < 2) { if (Math.abs(to - from) >= 1) scrollTo(to); return done(); }
  const ending = new AbortController();
  const how = { passive: true, signal: ending.signal };
  const [start, span] = [performance.now(), spanOf(to - from)];
  for (const kind of ["wheel", "touchmove", "pointerdown", "keydown"]) window.addEventListener(kind, () => ending.abort(), how);
  const step = (now: number) => {
    if (ending.signal.aborted) return done();
    const p = part(now, start, span);
    scrollTo(from + (to - from) * inOut(p));
    if (p < 1) return void requestAnimationFrame(step);
    ending.abort();
    done();
  };
  requestAnimationFrame(step);
}
