/** Files read side by side. Document AI reads the pages of one file in turn. */
export const PARTS_AT_ONCE = 3;

const WINDOW_MS = 10 * 60_000;
/** The server answers 300 status questions in ten minutes. */
const QUICK = 120;
const QUICK_MS = 600;
const SLOW_MS = 3_000;

/** When to ask next: quickly for the first minute or so, then slowly enough never to meet the server's limit. */
export class Pace {
  private asked: number[] = [];

  /** Books the next question, and says how long to wait for it. */
  next(now: number): number {
    this.asked = this.asked.filter((at) => at > now - WINDOW_MS);
    const last = this.asked[this.asked.length - 1];
    const at = last === undefined ? now : Math.max(now, last + (this.asked.length < QUICK ? QUICK_MS : SLOW_MS));
    this.asked.push(at);
    return at - now;
  }
}
