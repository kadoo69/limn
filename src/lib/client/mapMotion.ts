import { animate, motionValue, styleEffect, transformValue, type MotionValue } from "motion";
import type { MasteryLevel } from "@/lib/types";
import type { Cell } from "./mapLayout";
import { clamp } from "./penGeometry";

interface Paper {
  level: MasteryLevel;
  x: MotionValue<number>;
  y: MotionValue<number>;
  scale: MotionValue<number>;
  /** How far the idea has risen off the page while the reader is talking about it. */
  lift: MotionValue<number>;
  /** How far the new tint has run over the old one, 0 to 1. */
  spread: MotionValue<number>;
}
interface Link { from: string; to: string }

const SOAK_SECONDS = 0.9;
const LIFT = 7;
const TRAVEL_SECONDS = 0.85;
const BEADS = [4.2, 3.4, 2.7, 2, 1.4];
const SVG_NS = "http://www.w3.org/2000/svg";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const seconds = (s: number) => new Promise<void>((resolve) => setTimeout(resolve, s * 1_000));

/**
 * Everything that moves on the map. Each idea keeps its own springs, so a change that arrives
 * halfway carries on from the speed and place the last one had reached.
 */
export class MapMotion {
  private readonly papers = new Map<string, Paper>();
  private readonly listeners = new Set<() => void>();
  private inked = 0;
  private pouring = 0;
  private flowing = false;
  /** Where every idea was on screen just before the page changed around it. */
  private before: Map<string, { x: number; y: number }> | null = null;

  constructor(private readonly nodes: Map<string, HTMLElement>, private readonly edges: Map<string, SVGPathElement>) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  /** How many ideas have any ink, counted once it has settled, so the number never runs ahead of the map. */
  getInked = () => this.inked;

  attach(id: string, el: HTMLElement): () => void {
    const paper = this.paperFor(id);
    this.nodes.set(id, el);
    const stops = [
      styleEffect(el, {
        x: paper.x,
        y: transformValue(() => paper.y.get() - LIFT * paper.lift.get()),
        scale: transformValue(() => paper.scale.get() * (1 + 0.05 * paper.lift.get())),
      }),
    ];
    const wash = el.querySelector("[data-wash]");
    if (wash) stops.push(styleEffect(wash, { scale: paper.spread }));
    tint(el, paper.level, paper.level);
    return () => {
      stops.forEach((stop) => stop());
      if (this.nodes.get(id) === el) this.nodes.delete(id);
    };
  }

  /** The idea being spoken about rises a little, and settles when the reader moves on. Null settles them all. */
  name(id: string | null) {
    for (const [each, paper] of this.papers) {
      const up = each === id;
      this.nodes.get(each)?.toggleAttribute("data-named", up);
      if (still()) continue;
      animate(paper.lift, up ? 1 : 0, { type: "spring", visualDuration: up ? 0.32 : 0.5, bounce: up ? 0.28 : 0 });
    }
  }

  /** Lets the new tint run over every idea whose level changed, then opens the links that follow from it. */
  async pour(levels: [string, MasteryLevel][], opened: Link[]): Promise<void> {
    const changed = levels.filter(([id, level]) => this.paperFor(id).level !== level);
    const inked = levels.filter(([, level]) => level > 0).length;
    if (changed.length === 0) {
      if (!this.flowing) this.settle(inked);
      return;
    }
    this.flowing = true;
    const turn = ++this.pouring;
    // A kept session fills many ideas at once. They follow each other instead of flashing together.
    const step = changed.length > 3 ? Math.min(0.07, 0.8 / changed.length) : 0;
    changed.forEach(([id, level], i) => {
      const paper = this.paperFor(id);
      const el = this.nodes.get(id);
      const before = paper.level;
      paper.level = level;
      if (!el) return;
      if (still()) return tint(el, level, level);
      // A deeper tint runs in from the corner. A lighter one is what the old tint leaves as it draws back.
      const deeper = level > before;
      tint(el, Math.min(before, level) as MasteryLevel, Math.max(before, level) as MasteryLevel);
      paper.spread.jump(deeper ? 0 : 1);
      const run = animate(paper.spread, deeper ? 1 : 0, { type: "spring", visualDuration: SOAK_SECONDS, bounce: 0, delay: i * step });
      void run.finished.then(() => {
        if (paper.level === level) tint(el, level, level);
      });
    });
    if (!still()) await seconds(SOAK_SECONDS + step * changed.length);
    if (turn !== this.pouring) return;
    this.flowing = false;
    this.settle(inked);
    if (!still()) await Promise.all(opened.map((link) => this.sendAlong(link)));
  }

  /** Call just before the page changes around the map. The next layout then travels from here. */
  remember() {
    this.before = null;
    if (still()) return;
    const places = new Map<string, { x: number; y: number }>();
    for (const [id, el] of this.nodes) {
      const box = el.getBoundingClientRect();
      if (box.width > 0) places.set(id, { x: box.left + box.width / 2, y: box.top + box.height / 2 });
    }
    if (places.size === 0) return;
    this.before = places;
    // Two frames cover the new columns and the new card sizes, which arrive one after the other.
    requestAnimationFrame(() => requestAnimationFrame(() => (this.before = null)));
  }

  /** Runs after a layout and before paint, so the ideas never show in their new place first. */
  travel(root: HTMLElement, cells: Cell[]) {
    if (!this.before) return;
    const box = root.getBoundingClientRect();
    cells.forEach((cell, i) => {
      const from = this.before?.get(cell.id);
      if (!from) return;
      const paper = this.paperFor(cell.id);
      const spring = { type: "spring", visualDuration: TRAVEL_SECONDS, bounce: 0.08, delay: i * 0.012 } as const;
      const [vx, vy] = [paper.x.getVelocity(), paper.y.getVelocity()];
      paper.x.jump(from.x - (box.left + cell.x + cell.w / 2));
      paper.y.jump(from.y - (box.top + cell.y + cell.h / 2));
      animate(paper.x, 0, { ...spring, velocity: vx });
      animate(paper.y, 0, { ...spring, velocity: vy });
    });
    // Lines cannot follow fifteen springs, so they let go and take hold again as the ideas land.
    const lines = root.querySelector("[data-links]");
    if (lines) animate(lines, { opacity: [0, 1] }, { duration: 0.45, delay: TRAVEL_SECONDS * 0.7 });
  }

  /** A bead of ink runs down the line, and the idea it reaches gives a little as it lands. */
  private async sendAlong({ from, to }: Link) {
    const path = this.edges.get(`${from}>${to}`);
    const layer = path?.ownerSVGElement?.querySelector("[data-beads]");
    if (!path || !layer) return;
    const length = path.getTotalLength();
    const beads = BEADS.map((r) => {
      const bead = document.createElementNS(SVG_NS, "circle");
      bead.setAttribute("r", String(r));
      layer.append(bead);
      return bead;
    });
    await animate(0, 1, {
      duration: clamp(length / 320, 0.45, 1),
      ease: [0.45, 0, 0.35, 1],
      onUpdate: (share) =>
        beads.forEach((bead, i) => {
          const { x, y } = path.getPointAtLength(length * Math.max(0, share - i * 0.045));
          bead.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        }),
    });
    beads.forEach((bead) => bead.remove());
    animate(this.paperFor(to).scale, 1, { type: "spring", stiffness: 320, damping: 15, velocity: 1.5 });
  }

  private settle(inked: number) {
    if (this.inked === inked) return;
    this.inked = inked;
    this.listeners.forEach((l) => l());
  }

  private paperFor(id: string): Paper {
    let paper = this.papers.get(id);
    if (!paper) {
      const at = motionValue<number>;
      paper = { level: 0, x: at(0), y: at(0), scale: at(1), lift: at(0), spread: at(0) };
      this.papers.set(id, paper);
    }
    return paper;
  }
}

/** The card's settled colour, and the one running over it. When both are the same the card is one even tint. */
function tint(el: HTMLElement, below: MasteryLevel, above: MasteryLevel) {
  el.style.setProperty("--tint", `var(--level-${below})`);
  el.style.setProperty("--tint-new", `var(--level-${above})`);
}
