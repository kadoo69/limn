import { GROUPS, paint, type Job } from "./paint";

/** One picture for each group of sheets, in their order. */
export type Baked = ImageBitmap[];

interface Waiting { job: Job; wanted: () => boolean; done: (baked: Baked | null) => void }

const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Older browsers draw on the page itself, one sheet at a time with a rest after each. */
async function here(job: Job): Promise<Baked | null> {
  try {
    const steps = paint(job, (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h }));
    let step = steps.next();
    while (!step.done) {
      await pause();
      step = steps.next();
    }
    const { value } = step;
    const bitmaps = await Promise.all(GROUPS.map((group) => createImageBitmap(value[group])));
    for (const group of GROUPS) {
      value[group].width = 0;
      value[group].height = 0;
    }
    return bitmaps;
  } catch {
    return null;
  }
}

/** Draws the places one after another. What was asked for first is drawn first, and what nobody wants any more is left out. */
export class Bakery {
  private worker: Worker | null = null;
  private readonly queue: Waiting[] = [];
  private busy = false;

  constructor() {
    try {
      if (typeof OffscreenCanvas !== "undefined" && typeof OffscreenCanvas.prototype.transferToImageBitmap === "function") {
        this.worker = new Worker(new URL("./bake.worker.ts", import.meta.url), { type: "module" });
      }
    } catch {
      // Drawn on the page instead.
    }
  }

  /** soon: ahead of everything that is only being made ready. Null when it is no longer wanted. */
  bake(job: Job, wanted: () => boolean, soon = false): Promise<Baked | null> {
    return new Promise((done) => {
      this.queue[soon ? "unshift" : "push"]({ job, wanted, done });
      void this.next();
    });
  }

  close() {
    this.worker?.terminate();
    this.worker = null;
    this.queue.length = 0;
  }

  private async next() {
    if (this.busy) return;
    this.busy = true;
    for (let one = this.queue.shift(); one; one = this.queue.shift()) one.done(one.wanted() ? await this.draw(one.job) : null);
    this.busy = false;
  }

  private draw(job: Job): Promise<Baked | null> {
    const { worker } = this;
    if (!worker) return here(job);
    return new Promise((resolve) => {
      worker.onmessage = ({ data }: MessageEvent<Baked | null>) => {
        if (!data) {
          this.worker?.terminate();
          this.worker = null;
          return void resolve(here(job));
        }
        resolve(data);
      };
      worker.onerror = () => {
        this.worker?.terminate();
        this.worker = null;
        resolve(here(job));
      };
      worker.postMessage(job);
    });
  }
}
