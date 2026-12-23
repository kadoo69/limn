import { animate, motionValue, styleEffect, transformValue, type MotionValue } from "motion";
import type { Lang, PenCommand } from "@/lib/types";
import {
  circlePath, flightLift, flightSeconds, handEase, inkSeconds, linePath, strikePath, tickPath, type Point,
} from "./penGeometry";
import { findRange, lineBoxes } from "./textRange";
import type { VoicePlayer } from "./voicePlayer";

export type PenResult = "ran" | "rejected" | "yielded" | "stale";
export interface PenLogEntry { time: number; turn: number; line: string; result: PenResult }
export interface PenStamp { turn: number; nodeId: string | null }
export type PenPlace = { kind: "map" } | { kind: "passage"; nodeId: string };

/** What the pen can ask of the page. It works on named things only, never on pixels. */
export interface PenHost {
  nodeEl(id: string): HTMLElement | null;
  edgeEl(from: string, to: string): SVGPathElement | null;
  passageEl(nodeId: string): HTMLElement | null;
  reveal(place: PenPlace): void;
  /** The lines the light is on stay sharp while the rest of the page softens. Null clears it. */
  focus(el: Element | null): void;
  stamp(): PenStamp;
  log(entry: PenLogEntry): void;
  /** How loud the reader is, 0 to 1. The light around the pen follows it. */
  readonly voice: MotionValue<number>;
}

interface Stroke { d: string; width?: number }
type Shape = () => Stroke | null;
type Ink = "wash" | "highlight" | "red" | "tick";
interface Mark { path: SVGPathElement; shape: Shape; progress: number }
/** Lines before the first SAY do not depend on speech, so they may start while the voice is still loading. */
interface Group { lead: PenCommand[]; say: Extract<PenCommand, { op: "say" }> | null; draws: PenCommand[] }

const QUIET_MS = 1_500;
const MOVE_WINDOW_MS = 250;
const MOVE_COUNT = 3;
const MOVE_TRAVEL = 48;
const HEADER = 56;
const TOUCHES = ["pointerdown", "wheel", "touchstart", "keydown"];
const SVG_NS = "http://www.w3.org/2000/svg";

export function lineOf(command: PenCommand): string {
  switch (command.op) {
    case "say": return `SAY ${command.text}`;
    case "trace": return `TRACE ${command.from} -> ${command.to}`;
    case "underline": return `${command.tone === "red" ? "REDLINE" : "UNDERLINE"} ${command.nodeId} "${command.quote}"`;
    case "rest": return "REST";
    default: return `${command.op.toUpperCase()} ${command.nodeId}`;
  }
}

/** A SAY owns the drawing lines after it. */
function groupCommands(commands: PenCommand[]): Group[] {
  const groups: Group[] = [{ lead: [], say: null, draws: [] }];
  for (const command of commands) {
    const current = groups[groups.length - 1];
    if (command.op !== "say") (current.say ? current.draws : current.lead).push(command);
    else if (current.say === null) current.say = command;
    else groups.push({ lead: [], say: command, draws: [] });
  }
  return groups;
}

export class PenRunner {
  private layer: SVGGElement | null = null;
  private pen: HTMLElement | null = null;
  private marks: Mark[] = [];
  private readonly x = motionValue(0);
  private readonly y = motionValue(0);
  /** The arc of a hop, and how far the tip is off the page: 0 is pressing, 1 is in the air. */
  private readonly arc = motionValue(0);
  private readonly height = motionValue(1);
  private queue: Group[] | null = null;
  private join: ((commands: PenCommand[], lang: Lang) => void) | null = null;
  /** Where the tip belongs relative to the page, so it follows a scroll. */
  private anchor: (() => Point | null) | null = null;
  /** What the last mark was about, so the light can settle beside it instead of over the words. */
  private subject: Element | null = null;
  private active: AbortController | null = null;
  /** True before the first stroke, when a touch only restarts the wait. */
  private holding = false;
  private lastTouch = -Infinity;
  private moves: { t: number; x: number; y: number }[] = [];
  private frame = 0;
  private reduced = false;

  /** steady: the page must not scroll under someone who is only watching, as in the Home recording. */
  constructor(private readonly host: PenHost, private readonly voice: VoicePlayer, private readonly steady = false) {}

  attach(layer: SVGGElement, pen: HTMLElement): () => void {
    this.layer = layer;
    this.pen = pen;
    this.x.jump(window.innerWidth - 60);
    this.y.jump(window.innerHeight * 0.4);
    const [halo, tip] = Array.from(pen.children);
    const effects = [
      styleEffect(pen, { x: this.x, y: transformValue(() => this.y.get() - this.arc.get()) }),
      styleEffect(halo, { scale: transformValue(() => 0.86 + 0.3 * this.height.get() + 0.9 * this.host.voice.get()) }),
      styleEffect(tip, {
        scale: transformValue(() => 1.12 - 0.26 * this.height.get()),
        y: transformValue(() => -5 * this.height.get()),
      }),
    ];
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const readMotion = () => {
      this.reduced = motion.matches;
    };
    readMotion();

    const listening = new AbortController();
    const passive = { capture: true, passive: true, signal: listening.signal };
    motion.addEventListener("change", readMotion, { signal: listening.signal });
    for (const kind of TOUCHES) window.addEventListener(kind, () => this.touch(), passive);
    window.addEventListener("pointermove", (e) => this.pointerMoved(e), passive);
    window.addEventListener("scroll", () => this.refresh(), passive);
    window.addEventListener("resize", () => this.refresh(), passive);
    const sizes = new ResizeObserver(() => this.refresh());
    sizes.observe(document.body);

    return () => {
      listening.abort();
      effects.forEach((stop) => stop());
      sizes.disconnect();
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.clear();
      this.layer = null;
      this.pen = null;
    };
  }

  /** Runs one script. A newer script, a changed turn or the reader's hand ends it. */
  async run(commands: PenCommand[], lang: Lang): Promise<void> {
    this.active?.abort("stale");
    this.voice.stop();
    const controller = new AbortController();
    this.active = controller;
    const { signal } = controller;
    const stamp = this.host.stamp();
    this.fadeMarks();

    const queue: Group[] = [];
    const waiting = new Set<PenCommand>();
    const add = (more: PenCommand[], spoken: Lang) => {
      for (const command of more) waiting.add(command);
      for (const group of groupCommands(more)) {
        if (group.say) void this.voice.prepare(group.say.text, spoken);
        queue.push(group);
      }
      lang = spoken;
    };
    add(commands, lang);
    this.queue = queue;
    this.join = add;

    const settle = (command: PenCommand, result: PenResult) => {
      if (!waiting.delete(command)) return;
      this.host.log({ time: Date.now(), turn: stamp.turn, line: lineOf(command), result });
    };
    const allowed = () => {
      const now = this.host.stamp();
      if (now.turn !== stamp.turn || now.nodeId !== stamp.nodeId) controller.abort("stale");
      return !signal.aborted;
    };
    const perform = async (draws: PenCommand[]) => {
      for (const command of draws) {
        if (!allowed()) return;
        const ran = await this.perform(command, signal);
        if (!signal.aborted) settle(command, ran ? "ran" : "rejected");
      }
    };

    this.holding = true;
    await this.untilQuiet(signal);
    if (this.active === controller) this.holding = false;

    for (let group = queue.shift(); group && allowed(); group = queue.shift()) {
      const { lead, say, draws } = group;
      const speech = say && this.voice.say(say.text, lang);
      await perform(lead);
      if (speech) await Promise.race([speech.started, aborted(signal)]);
      if (say && !signal.aborted) settle(say, "ran");
      await perform(draws);
      if (speech) await Promise.race([speech.done, aborted(signal)]);
    }
    if (this.queue === queue) this.queue = this.join = null;
    if (!signal.aborted) await this.settleLight(signal);
    for (const command of [...waiting]) settle(command, signal.reason === "yielded" ? "yielded" : "stale");
    if (this.active === controller) {
      this.active = null;
      this.host.focus(null);
    }
  }

  /** Adds a script to the one that is running, so the next question never cuts a stroke short. */
  follow(commands: PenCommand[], lang: Lang): void {
    if (this.join && this.active && !this.active.signal.aborted) this.join(commands, lang);
    else void this.run(commands, lang);
  }

  /** While the reader talks the pen only leans towards an idea. It never draws. */
  async drift(nodeId: string): Promise<void> {
    if (this.active || performance.now() - this.lastTouch < QUIET_MS) return;
    const el = this.host.nodeEl(nodeId);
    if (!el || !besideNode(el)) return;
    const controller = new AbortController();
    this.active = controller;
    await this.fly(() => besideNode(el), controller.signal);
    if (this.active === controller) this.active = null;
  }

  /** Stops the pen and the voice. Used when the reader starts talking or leaves the page. */
  hush() {
    this.active?.abort("yielded");
    this.active = null;
    this.host.focus(null);
    this.voice.stop();
  }

  clear() {
    this.hush();
    for (const { path } of this.marks) path.remove();
    this.marks = [];
    this.anchor = null;
    this.subject = null;
    this.queue = this.join = null;
    if (this.pen) this.pen.style.opacity = "0";
  }

  /** Redraws every mark where its target is now. */
  refresh() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      for (const mark of this.marks) this.redraw(mark);
      if (this.active || !this.anchor || !this.pen) return;
      const point = this.anchor();
      if (point) {
        this.x.jump(point.x);
        this.y.jump(point.y);
      }
      this.pen.style.opacity = point ? "1" : "0";
    });
  }

  private touch() {
    // Someone watching a recording on Home is scrolling the page, not taking the pen.
    if (this.steady) return;
    this.lastTouch = performance.now();
    if (!this.holding) this.active?.abort("yielded");
  }

  private pointerMoved(e: PointerEvent) {
    if (!(e.target instanceof Element) || !e.target.closest("[data-pen-area]")) return;
    const t = performance.now();
    this.moves = [...this.moves.filter((m) => t - m.t < MOVE_WINDOW_MS), { t, x: e.clientX, y: e.clientY }];
    let travel = 0;
    for (let i = 1; i < this.moves.length; i++) {
      travel += Math.hypot(this.moves[i].x - this.moves[i - 1].x, this.moves[i].y - this.moves[i - 1].y);
    }
    if (this.moves.length >= MOVE_COUNT && travel >= MOVE_TRAVEL) this.touch();
  }

  private async untilQuiet(signal: AbortSignal) {
    while (!signal.aborted) {
      const left = QUIET_MS - (performance.now() - this.lastTouch);
      if (left <= 0) return;
      await Promise.race([new Promise((resolve) => setTimeout(resolve, Math.min(left, 100))), aborted(signal)]);
    }
  }

  private async perform(command: PenCommand, signal: AbortSignal): Promise<boolean> {
    switch (command.op) {
      case "say":
      case "rest":
        return true;
      case "circle":
      case "strike":
      case "tick": {
        const el = await this.find({ kind: "map" }, () => this.host.nodeEl(command.nodeId), signal);
        if (!el) return false;
        const shape = () => {
          const box = visibleBox(el);
          if (!box) return null;
          if (command.op === "circle") return { d: circlePath(box, command.nodeId) };
          return { d: command.op === "tick" ? tickPath(box) : strikePath(box, command.nodeId) };
        };
        const ink = { circle: "wash", strike: "red", tick: "tick" } as const;
        const drawn = await this.draw(shape, ink[command.op], signal);
        // The idea keeps its own red line, so the pen's stroke gives way to it.
        const mark = drawn && command.op === "strike" ? this.marks.pop() : undefined;
        if (mark) setTimeout(() => this.fade([mark]), 500);
        return drawn;
      }
      case "trace": {
        const el = await this.find({ kind: "map" }, () => this.host.edgeEl(command.from, command.to), signal);
        return el ? this.draw(() => edgeOnScreen(el), "wash", signal) : false;
      }
      case "open": {
        const place = { kind: "passage", nodeId: command.nodeId } as const;
        const el = await this.find(place, () => this.host.passageEl(command.nodeId), signal);
        if (!el) return false;
        await this.fly(() => {
          const box = visibleBox(el);
          return box && { x: box.left + 2, y: box.top + 18 };
        }, signal);
        return true;
      }
      case "underline": {
        const place = { kind: "passage", nodeId: command.nodeId } as const;
        const root = await this.find(place, () => this.host.passageEl(command.nodeId), signal);
        const range = root && findRange(root, command.quote);
        if (!range) return false;
        const words = range.startContainer.parentElement;
        await this.bringIntoView(words, signal);
        if (!signal.aborted) this.host.focus(words);
        const count = lineBoxes(range).length;
        const correcting = command.tone === "red";
        for (let i = 0; i < count && !signal.aborted; i++) {
          const shape = () => {
            const line = lineBoxes(range)[i];
            if (!line) return null;
            const seed = `${command.nodeId}${i}`;
            if (correcting) return { d: linePath(line.left, line.right, line.bottom - line.height * 0.12, seed) };
            const middle = line.top + line.height * 0.52;
            return { d: linePath(line.left - 2, line.right + 2, middle, seed), width: Math.min(30, line.height * 0.72) };
          };
          await this.draw(shape, correcting ? "red" : "highlight", signal);
        }
        return count > 0;
      }
    }
  }

  private async settleLight(signal: AbortSignal) {
    const el = this.subject;
    if (!el?.isConnected) return;
    await this.fly(() => {
      const box = visibleBox(el);
      return box && { x: Math.min(box.right + 18, window.innerWidth - 16), y: box.bottom + 12 };
    }, signal);
  }

  /** Asks the page to show the target, then waits a few frames for it to appear. */
  private async find<T extends Element>(place: PenPlace, look: () => T | null, signal: AbortSignal): Promise<T | null> {
    this.host.reveal(place);
    for (let tries = 0; tries < 30 && !signal.aborted; tries++) {
      const el = look();
      if (el && el.getClientRects().length > 0) {
        await this.bringIntoView(el, signal);
        this.subject = place.kind === "map" && el instanceof SVGElement ? this.subject : el;
        return look();
      }
      await nextFrame();
    }
    return null;
  }

  private async bringIntoView(el: Element | null, signal: AbortSignal) {
    if (!el || this.steady) return;
    const box = el.getBoundingClientRect();
    const dock = document.querySelector("[data-dock]")?.getBoundingClientRect();
    const covered = dock && dock.height > 0 && dock.left < box.right && dock.right > box.left;
    const bottom = covered ? dock.top : window.innerHeight;
    if (box.top >= topInset(box) + 8 && box.bottom <= bottom - 8) return;
    el.scrollIntoView({ block: "center", behavior: this.reduced ? "auto" : "smooth" });
    let last = NaN;
    for (let i = 0; i < 60 && !signal.aborted; i++) {
      await nextFrame();
      const { top } = el.getBoundingClientRect();
      if (i > 4 && Math.abs(top - last) < 0.5) return;
      last = top;
    }
  }

  private async draw(shape: Shape, ink: Ink, signal: AbortSignal): Promise<boolean> {
    if (!this.layer || !shape()) return false;
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("class", `pen-mark pen-${ink}`);
    path.setAttribute("pathLength", "1");
    const mark: Mark = { path, shape, progress: 0 };
    this.layer.append(path);
    this.redraw(mark);
    if (this.pen) this.pen.dataset.correcting = String(ink === "red");

    await this.fly(() => pointOn(path, 0), signal);
    if (signal.aborted) {
      path.remove();
      return false;
    }
    this.marks.push(mark);
    this.anchor = () => (mark.shape() ? pointOn(path, 1) : null);
    const show = (share: number) => {
      mark.progress = share;
      this.redraw(mark);
    };
    if (this.reduced) {
      show(1);
      path.animate([{ opacity: 0 }, { opacity: 1 }], 180);
      this.put(pointOn(path, 1));
      return true;
    }
    animate(this.height, 0, { type: "spring", visualDuration: 0.12, bounce: 0.2 });
    const stroke = animate(0, 1, {
      duration: inkSeconds(path.getTotalLength()),
      ease: handEase((share) => pointOn(path, share)),
      onUpdate: (share) => {
        show(share);
        this.put(pointOn(path, share));
      },
    });
    await Promise.race([stroke.finished, aborted(signal)]);
    if (signal.aborted) {
      // The hand has gone, but the ink it left runs on to the end of its line.
      stroke.stop();
      animate(mark.progress, 1, { duration: 0.3, ease: "easeOut", onUpdate: show });
      this.coast();
      return true;
    }
    show(1);
    animate(this.height, 0.7, { type: "spring", visualDuration: 0.25, bounce: 0 });
    return true;
  }

  /** A hop to a named place. Springs start from the speed the tip already has, so nothing jumps. */
  private async fly(target: () => Point | null, signal: AbortSignal) {
    const first = target();
    if (!first || !this.pen || signal.aborted) return;
    this.anchor = target;
    this.pen.style.opacity = "1";
    if (this.reduced) return this.put(first);

    const distance = Math.hypot(first.x - this.x.get(), first.y - this.y.get());
    const length = flightSeconds(distance);
    let aim = first;
    const head = (left: number) => {
      const spring = { type: "spring", visualDuration: Math.max(0.16, left * 0.72), bounce: 0 } as const;
      animate(this.x, aim.x, spring);
      animate(this.y, aim.y, spring);
    };
    animate(this.height, 1, { type: "spring", visualDuration: 0.16, bounce: 0 });
    animate(this.arc, flightLift(distance), { type: "spring", visualDuration: length * 0.4, bounce: 0 });
    head(length);

    const startedAt = performance.now();
    let landing = false;
    while (!signal.aborted) {
      await nextFrame();
      const spent = (performance.now() - startedAt) / 1_000;
      const now = target();
      if (now && Math.hypot(now.x - aim.x, now.y - aim.y) > 1) {
        aim = now;
        head(length - spent);
      }
      if (!landing && spent > length * 0.42) {
        landing = true;
        animate(this.arc, 0, { type: "spring", visualDuration: length * 0.42, bounce: 0 });
      }
      const near = Math.hypot(this.x.get() - aim.x, this.y.get() - aim.y) + Math.abs(this.arc.get()) < 1.5;
      if ((landing && near) || spent > length * 1.6) break;
    }
    if (signal.aborted) return this.coast();
    this.arc.jump(0);
    this.put(aim);
  }

  /** Let go mid-movement: the tip lifts and rolls to a stop, and a new target can pick it up on the way. */
  private coast() {
    const spring = { type: "spring", visualDuration: 0.4, bounce: 0 } as const;
    const glide = (value: MotionValue<number>) => animate(value, value.get() + value.getVelocity() * 0.09, spring);
    glide(this.x);
    glide(this.y);
    animate(this.arc, 0, spring);
    animate(this.height, 1, spring);
    const [x, y] = [this.x, this.y];
    this.anchor = () => ({ x: x.get(), y: y.get() });
  }

  private put(point: Point) {
    this.x.stop();
    this.y.stop();
    this.x.set(point.x);
    this.y.set(point.y);
  }

  private redraw(mark: Mark) {
    const stroke = mark.shape();
    if (stroke) mark.path.setAttribute("d", stroke.d);
    if (stroke?.width) mark.path.style.strokeWidth = `${stroke.width}px`;
    mark.path.style.visibility = stroke && mark.progress > 0 ? "visible" : "hidden";
    mark.path.style.strokeDashoffset = String(1 - mark.progress);
  }

  private fadeMarks() {
    this.fade(this.marks);
    this.marks = [];
  }

  private fade(marks: Mark[]) {
    for (const { path } of marks) {
      path.style.opacity = "0";
      setTimeout(() => path.remove(), 260);
    }
  }
}

/** The header, plus the question where it sticks to the top of a narrow screen. */
function topInset(target: DOMRect): number {
  let inset = HEADER;
  for (const el of document.querySelectorAll("[data-sticks]")) {
    const box = el.getBoundingClientRect();
    const covers = getComputedStyle(el).position === "sticky" && box.left < target.right && box.right > target.left;
    if (covers) inset = Math.max(inset, HEADER + box.height);
  }
  return inset;
}

/** Null when the target is scrolled out of its own panel, so ink never floats over other things. */
function visibleBox(el: Element): DOMRect | null {
  const box = el.getBoundingClientRect();
  if (box.width === 0) return null;
  const panel = el.closest("[data-scroller]")?.getBoundingClientRect();
  const middle = box.top + box.height / 2;
  // A panel that is only a wrapper on narrow screens has no box of its own.
  return panel && panel.width > 0 && (middle < panel.top || middle > panel.bottom) ? null : box;
}

function besideNode(el: Element): Point | null {
  const box = visibleBox(el);
  return box && { x: box.right - 14, y: box.bottom - 6 };
}

function edgeOnScreen(edge: SVGPathElement): Stroke | null {
  const svg = edge.ownerSVGElement;
  const d = edge.getAttribute("d");
  if (!svg || !d) return null;
  const { left, top } = svg.getBoundingClientRect();
  let index = 0;
  const moved = d.replace(/-?\d+(\.\d+)?/g, (v) => (Number(v) + (index++ % 2 === 0 ? left : top)).toFixed(1));
  return { d: moved };
}

function pointOn(path: SVGPathElement, share: number): Point {
  const { x, y } = path.getPointAtLength(path.getTotalLength() * share);
  return { x, y };
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function aborted(signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
}
