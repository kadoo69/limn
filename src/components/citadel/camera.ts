import { WINDOW } from "./layout";

/** What the eye is on: a point of the drawing, and how many times larger than at rest it is seen. */
export interface Shot { x: number; y: number; zoom: number }
/** The stage, and the drawing at rest on it, in pixels. unit: the size of one unit of the drawing. */
export interface Stage { w: number; h: number; left: number; top: number; unit: number }

/** Where a window comes to rest when the reader stands before it. Room.module.css has the same numbers, so the card lies exactly over the window. */
export const FRAME = { tall: 0.34, wide: 0.56, middle: 0.44 };
const GATE_ZOOM = 1.9;
/** How far the eye draws back between two towers, so the whole way across is seen. */
const DRAW_BACK = 0.5;

export function shotOf(stage: Stage, target: { x: number; y: number } | null, gate = false): Shot {
  if (!target) return { x: (stage.w / 2 - stage.left) / stage.unit, y: (stage.h * FRAME.middle - stage.top) / stage.unit, zoom: 1 };
  return { ...target, zoom: gate ? GATE_ZOOM : Math.min(stage.h * FRAME.tall, stage.w * FRAME.wide) / (WINDOW.h * stage.unit) };
}

/** Whether two shots stand before windows of different towers. */
export const crossing = (from: Shot, to: Shot) => Math.abs(from.x - to.x) > 1 && Math.abs(Math.log(to.zoom / from.zoom)) < 0.3;

/** The eye part of the way from one shot to another. While it closes in, everything runs out from one fixed point, so nothing slides. */
export function between(from: Shot, to: Shot, t: number): Shot {
  const zoom = from.zoom * (to.zoom / from.zoom) ** t * (crossing(from, to) ? 1 - (1 - DRAW_BACK) * Math.sin(Math.PI * t) : 1);
  const closing = Math.abs(Math.log(to.zoom / from.zoom)) >= 0.3;
  const share = closing ? (1 / from.zoom - 1 / zoom) / (1 / from.zoom - 1 / to.zoom) : t;
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, zoom };
}

export function transformOf(stage: Stage, { x, y, zoom }: Shot): string {
  const [left, top] = [stage.w / 2 - zoom * (stage.left + x * stage.unit), stage.h * FRAME.middle - zoom * (stage.top + y * stage.unit)];
  return `translate(${left.toFixed(2)}px, ${top.toFixed(2)}px) scale(${zoom.toFixed(4)})`;
}
