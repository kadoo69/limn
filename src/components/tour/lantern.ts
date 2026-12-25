import { between, placeWords, poolOf, restAt, type Pool, type Room, type Side } from "./geometry";

/** The light has no sharp edge, so a picture of a third of the size is enough, and drawing it costs next to nothing. */
const FINE = 3;
/** The dark, and how much of it there is. */
const DARK = "52 21 7";
const DEPTH = 0.8;
/** The edge of the light: a wide faint one first, then the clear middle. In pixels of the window. */
const EDGES = [{ past: 20, blur: 54, clear: 0.42 }, { past: 0, blur: 17, clear: 1 }];
/** No corner is rounder than this, so a paragraph keeps its corners in the light. */
const ROUND = 46;
const GLIDE_MS = 640;
/** The first light answers a press, so it is quicker. */
const FIRST_MS = 260;
const FADE_MS = 200;
const EDGE = 20;

/** The control as the light sees it. Of a sentence that runs over many lines, the first few. */
const LINES = 3;
function boxOf(control: Element) {
  const lines = [...control.getClientRects()];
  if (lines.length <= LINES) return control.getBoundingClientRect();
  const some = lines.slice(0, LINES);
  const [left, top] = [Math.min(...some.map((r) => r.left)), Math.min(...some.map((r) => r.top))];
  return new DOMRect(left, top, Math.max(...some.map((r) => r.right)) - left, Math.max(...some.map((r) => r.bottom)) - top);
}

const soft = (p: number) => 1 - (1 - p) ** 3;
const inOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);
const part = (now: number, from: number, span: number) => Math.max(0, Math.min(1, (now - from) / span));
const spanOf = (way: number) => Math.min(1_150, 440 + Math.abs(way) * 0.3);
const scrollTo = (top: number) => window.scrollTo({ top, behavior: "instant" });

export interface Parts { light: HTMLCanvasElement; words: HTMLElement; /** Catches presses beside the control. */ around: HTMLElement; /** As high as the safe areas are, to measure them. */ safe: HTMLElement }

/** The lamp somebody carries through the page. It brings a control into view, goes there, and stays on it whatever the page does. */
export class Lantern {
  private frame = 0;
  private control: Element | null = null;
  private pool: Pool | null = null;
  private glide = { from: null as Pool | null, start: 0, span: GLIDE_MS };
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
    const box = boxOf(control);
    const rest = restAt(box, this.parts.words.offsetHeight, room);
    this.control = control;
    this.side = null;
    this.onArrive = onArrive;
    this.lost = 0;
    this.parts.around.style.clipPath = "";
    if (this.still) {
      if (rest !== null) scrollTo(window.scrollY + box.top - rest);
      this.scroll = null;
      this.glide = { from: this.pool, start: now, span: FADE_MS };
      return;
    }
    const span = rest === null ? 0 : spanOf(box.top - rest);
    this.scroll = rest === null ? null : { from: window.scrollY, start: now, span, rest };
    // The page moves first, and the light comes to where the control will stand.
    this.glide = { from: this.pool ?? { x: innerWidth / 2, y: innerHeight / 2, rx: innerWidth * 1.2, ry: innerHeight * 1.2 }, start: now + span * 0.55, span: this.pool ? GLIDE_MS : FIRST_MS };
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
    let box = boxOf(control);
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
      box = boxOf(control);
    }
    const { from, start, span } = this.glide;
    const p = part(now, start, span);
    const room = this.room();
    const lit = poolOf(box, { left: 0, top: 0, right: innerWidth, bottom: innerHeight });
    // Where nothing may move, one light fades into the other.
    const fades = this.still && from !== null && p < 1;
    this.pool = from && !this.still ? between(from, lit, soft(p)) : lit;
    const words = { width: this.parts.words.offsetWidth, height: this.parts.words.offsetHeight };
    const key = [this.pool.x, this.pool.y, this.pool.rx, this.pool.ry, words.width, words.height, room.bottom, room.right, fades ? p : 1, p > 0.55].map((n) => (typeof n === "number" ? n.toFixed(1) : n)).join();
    if (key === this.drawn) return;
    this.drawn = key;
    this.shine(fades ? [[from, 1 - p], [lit, p]] : [[this.pool, 1]]);
    if (p < 0.55 || this.scroll) return;
    const at = placeWords(box, words, room, this.side);
    this.side = at.side;
    this.parts.words.style.transform = `translate3d(${at.left}px, ${at.top}px, 0)`;
    const [l, t, r, b] = [box.left - 6, box.top - 6, box.right + 6, box.bottom + 6].map(Math.round);
    this.parts.around.style.clipPath = `path(evenodd, "M-99 -99H9999V9999H-99Z M${l} ${t}H${r}V${b}H${l}Z")`;
    this.onArrive?.();
    this.onArrive = null;
  };

  /** All of the window in the dark but for the light. Of more than one, each is there as much as its number says. */
  private shine(pools: [Pool, number][]) {
    const { light } = this.parts;
    const [w, h] = [Math.ceil(light.clientWidth / FINE), Math.ceil(light.clientHeight / FINE)];
    if (light.width !== w || light.height !== h) { light.width = w; light.height = h; }
    const ctx = light.getContext("2d");
    if (!ctx) return;
    ctx.globalCompositeOperation = "source-over";
    ctx.shadowColor = "transparent";
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = `rgb(${DARK} / ${DEPTH})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "destination-out";
    // Only the soft shadow of the shape is used. The shape itself lies far outside the picture.
    const away = w * 4 + 9_000;
    ctx.shadowOffsetX = away;
    ctx.fillStyle = "#000";
    for (const [{ x, y, rx, ry }, much] of pools) for (const { past, blur, clear } of EDGES) {
      const [a, b] = [(rx + past) / FINE, (ry + past) / FINE];
      ctx.shadowBlur = blur / FINE;
      ctx.shadowColor = `rgb(0 0 0 / ${clear * much})`;
      ctx.beginPath();
      ctx.roundRect(x / FINE - a - away, y / FINE - b, a * 2, b * 2, Math.min(a, b, (ROUND + past) / FINE));
      ctx.fill();
    }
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
