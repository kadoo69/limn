import type { SceneRoom } from "@/lib/citadel/types";

/** One shape for each person, so the lanterns can be told apart without their colours: round, pointed, square, and flared. */
const SHAPES = [
  "M0 4C8 4 11 9 11 15C11 21 8 26 0 26C-8 26 -11 21 -11 15C-11 9 -8 4 0 4Z",
  "M0 2L11 15L0 29L-11 15Z",
  "M-9 4H9V26H-9Z",
  "M-4 4H4L11.500 26H-11.500Z",
];
export const shapeOf = (tint: number) => SHAPES[tint % SHAPES.length];
/** From one lantern to the next. Four of them are as wide as the window they hang under. */
export const PITCH = 27;

/** A lantern hung at (x, y). Bright has a flame in it, dim has only its paper, and out is only an outline. */
export function Lantern({ x, y, tint, lit }: { x: number; y: number } & SceneRoom["lamps"][number]) {
  const colour = `var(--lamp-${tint % SHAPES.length})`;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path fill="var(--c-umber)" d="M-0.900 0H0.900V5H-0.900ZM-4 2.500H4V5H-4Z" />
      {lit === "out" ? <path fill="none" stroke={colour} strokeWidth="2" d={shapeOf(tint)} /> : <path fill={colour} fillOpacity={lit === "dim" ? 0.42 : 1} stroke="var(--c-umber)" strokeOpacity="0.6" strokeWidth="1.200" d={shapeOf(tint)} />}
      {lit === "bright" && <path fill="var(--flame)" d="M0 9C4 14 5 17 4 20C3 23.500 -3 23.500 -4 20C-5 17 -2 14 0 9Z" />}
    </g>
  );
}

/** The same lantern beside a person's name. */
export function LanternMark({ tint }: { tint: number }) {
  return <svg viewBox="-13 0 26 30" width="18" height="21" aria-hidden="true"><path fill={`var(--lamp-${tint % SHAPES.length})`} d={shapeOf(tint)} /></svg>;
}
