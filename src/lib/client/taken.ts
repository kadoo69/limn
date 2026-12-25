/** A book taken off the shelf is the one that arrives on its own page, so it says where it was standing. */
export interface Taken { bookId: string; left: number; bottom: number; height: number; turned: number; at: number }

/** After this long it was not the same movement any more. */
const STALE_MS = 6000;
let taken: Taken | null = null;

/** Degrees a piece is turned about its upright edge now, moving or not. */
export function turnOf(el: Element): number {
  const { transform } = getComputedStyle(el);
  if (!transform || transform === "none") return 0;
  const m = new DOMMatrixReadOnly(transform);
  return (Math.atan2(-m.m13, m.m11) * 180) / Math.PI;
}

/** Call as the link of a book on the shelf is followed. */
export function takeDown(bookId: string, volume: HTMLElement) {
  const turn = volume.querySelector("[data-turn]");
  if (!turn) return;
  const { left, bottom } = volume.getBoundingClientRect();
  taken = { bookId, left, bottom, height: volume.offsetHeight, turned: turnOf(turn), at: performance.now() };
}

/** Where this book was standing a moment ago, if it was. Asked once. */
export function cameFrom(bookId: string): Taken | null {
  const from = taken;
  taken = null;
  return from?.bookId === bookId && performance.now() - from.at < STALE_MS ? from : null;
}
