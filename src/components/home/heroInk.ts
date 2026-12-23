import { animate, type AnimationPlaybackControls } from "motion";
import { flightLift, flightSeconds, handEase, linePath, type Point } from "@/lib/client/penGeometry";
import { lineBoxes } from "@/lib/client/textRange";

const SVG = "http://www.w3.org/2000/svg";
export const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * One light works on Home. It is the dot of the i, it is Talk, and it is the pen. This moves it
 * between them, and draws the line from a reader's words to the words in the book.
 */
export class HeroInk {
  private running = new Set<AnimationPlaybackControls>();
  private turn = 0;
  private redraw: (() => void) | null = null;

  constructor(private readonly root: HTMLElement, private readonly light: HTMLElement, private readonly svg: SVGSVGElement) {}

  private get dot() {
    return document.querySelector<HTMLElement>("[data-pen-home]");
  }

  /** Where something is, from the corner of the hero. */
  private middle(el: Element): Point {
    const [box, at] = [this.root.getBoundingClientRect(), el.getBoundingClientRect()];
    return { x: at.left + at.width / 2 - box.left, y: at.top + at.height / 2 - box.top };
  }

  private put({ x, y }: Point) {
    this.light.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  private async keep(controls: AnimationPlaybackControls) {
    this.running.add(controls);
    await controls.finished;
    this.running.delete(controls);
  }

  private hop(from: Point, to: Point, seconds?: number) {
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    return this.keep(animate(0, 1, {
      duration: seconds ?? flightSeconds(far),
      ease: [0.5, 0, 0.15, 1],
      onUpdate: (t) => this.put({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * flightLift(far) }),
    }));
  }

  /** Stops everything and puts the light back where the page is at rest. */
  settle(atHome: boolean) {
    this.turn++;
    this.running.forEach((c) => c.stop());
    this.running.clear();
    this.redraw = null;
    this.svg.replaceChildren();
    this.light.style.opacity = "0";
    if (this.dot) this.dot.style.opacity = atHome ? "" : "0";
  }

  /** From the i to Talk, as the book shuts. */
  async lend(target: HTMLElement) {
    this.settle(false);
    if (still() || !this.dot) return void (target.dataset.lit = "true");
    const turn = this.turn;
    target.dataset.lit = "false";
    this.put(this.middle(this.dot));
    this.light.style.opacity = "1";
    await this.hop(this.middle(this.dot), this.middle(target), 1.15);
    if (turn !== this.turn) return;
    target.dataset.lit = "true";
    this.light.style.opacity = "0";
  }

  /** Draws from the reader's words to the line, or ticks every line when nothing is missing. */
  async mark(lineIds: string[], tone: "pen" | "ink", from: Element | null, swift: boolean) {
    this.settle(false);
    const turn = this.turn;
    const strokes = () => this.strokes(lineIds, tone, from);
    const drawn = strokes();
    this.redraw = () => {
      this.svg.replaceChildren();
      strokes();
    };
    if (!drawn.length || still()) return this.settleDrawn();
    for (const path of drawn) {
      path.style.strokeDasharray = "1 1";
      path.style.strokeDashoffset = "1";
    }
    const on = (path: SVGPathElement, share: number): Point => {
      const box = this.svg.getBoundingClientRect();
      const root = this.root.getBoundingClientRect();
      const { x, y } = path.getPointAtLength(path.getTotalLength() * share);
      return { x: x + box.left - root.left, y: y + box.top - root.top };
    };
    let at = swift && from ? this.middle(from) : on(drawn[0], 0);
    this.put(at);
    this.light.style.opacity = "1";
    for (const path of drawn) {
      const start = on(path, 0);
      if (Math.hypot(start.x - at.x, start.y - at.y) > 6) await this.hop(at, start, 0.32);
      if (turn !== this.turn) return;
      await this.keep(animate(0, 1, {
        duration: Math.max(0.24, path.getTotalLength() / (swift ? 1_600 : 1_050)),
        ease: handEase((share) => on(path, share)),
        onUpdate: (share) => {
          path.style.strokeDashoffset = String(1 - share);
          this.put(on(path, share));
        },
      }));
      if (turn !== this.turn) return;
      at = on(path, 1);
    }
    if (this.dot) {
      await this.hop(at, this.middle(this.dot), 1.1);
      if (turn !== this.turn) return;
    }
    this.settleDrawn();
  }

  private settleDrawn() {
    for (const path of Array.from(this.svg.children)) if (path instanceof SVGElement) path.style.cssText = "";
    this.light.style.opacity = "0";
    if (this.dot) this.dot.style.opacity = "";
  }

  /** The words move when the window does, so the ink is laid again under them. */
  refresh() {
    if (this.running.size === 0) this.redraw?.();
  }

  private strokes(lineIds: string[], tone: "pen" | "ink", from: Element | null): SVGPathElement[] {
    const box = this.svg.getBoundingClientRect();
    const ds: string[] = [];
    for (const [n, id] of lineIds.entries()) {
      const el = this.root.querySelector(`[data-line="${id}"]`);
      if (!el) continue;
      const range = document.createRange();
      range.selectNodeContents(el);
      const all = lineBoxes(range);
      // The painted initial is taller than a line of type and is not underlined.
      const usual = Math.min(...all.map((r) => r.height));
      const lines = all.filter((r) => r.height < usual * 1.6).sort((a, b) => a.top - b.top);
      if (!lines.length) continue;
      if (lineIds.length > 1) {
        const x = el.getBoundingClientRect().left - box.left - 26;
        const y = lines[0].top - box.top + usual * 0.62;
        ds.push(`M${x} ${y}l5 6.500c3-8 7-13 13-17`);
        continue;
      }
      const under = (r: DOMRect) => r.bottom - box.top - r.height * 0.1;
      if (from && n === 0) {
        const start = from.getBoundingClientRect();
        const [x1, y1, x2, y2] = [start.right - box.left + 10, start.top - box.top + start.height / 2, lines[0].left - box.left - 3, under(lines[0])];
        if (x1 < x2) {
          const reach = (x2 - x1) * 0.52;
          ds.push(`M${x1.toFixed(1)} ${y1.toFixed(1)}C${(x1 + reach).toFixed(1)} ${y1.toFixed(1)} ${(x2 - reach).toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`);
        }
      }
      for (const [i, r] of lines.entries()) ds.push(linePath(r.left - box.left - 2, r.right - box.left + 2, under(r), id + i));
    }
    return ds.map((d) => {
      const path = document.createElementNS(SVG, "path");
      path.setAttribute("d", d);
      path.setAttribute("pathLength", "1");
      path.dataset.tone = tone;
      this.svg.append(path);
      return path;
    });
  }
}
