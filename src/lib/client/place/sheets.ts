import type { Ink } from "./light";

/** One piece of paper. line: only its outline is cut, this wide. holes: an outline inside another is a hole. */
export interface Shape { ink: Ink; d: string; line?: number; holes?: boolean }
/** One sheet. near: 0 is the sky, 1 is closest to the eye. field: it belongs to the thing in the middle, and moves with it from part to part. */
export interface Sheet { near: number; shapes: Shape[]; field?: boolean }

export const field = (near: number, ...shapes: Shape[]): Sheet => ({ near, shapes, field: true });
export const sheet = (near: number, ...shapes: Shape[]): Sheet => ({ near, shapes });
export const s = (ink: Ink, d: string, more?: Partial<Shape>): Shape => ({ ink, d, ...more });

/** An outline drawn around 0 0, set down at x and y, k times as large. */
function moved(d: string, x: number, y: number, k: number): string {
  return d.replace(/([a-zA-Z])([^a-zA-Z]*)/g, (_, step: string, rest: string) => {
    const v = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    const kind = step.toUpperCase();
    // A small letter counts from where the last step ended, so it is only made larger.
    const [ox, oy] = step === kind ? [x, y] : [0, 0];
    const at = (n: number, i: number) => {
      if (kind === "A") return [n * k, n * k, n, n, n, ox + n * k, oy + n * k][i % 7];
      return kind === "H" || (kind !== "V" && i % 2 === 0) ? ox + n * k : oy + n * k;
    };
    return step + v.map((n, i) => +at(n, i).toFixed(1)).join(" ");
  });
}

export const put = (shapes: Shape[], x: number, y: number, k = 1): Shape[] =>
  shapes.map((one) => ({ ...one, d: moved(one.d, x, y, k), ...(one.line && { line: one.line * k }) }));
