import type { Run, Stair, TowerPlace } from "./layout";
import { WALL } from "./layout";
import { n, type Cut } from "./tones";

const range = (count: number) => Array.from({ length: count }, (_, i) => i);

/** Steps from one side of a gap to the other. On one level it is a small bridge on an arch. */
export function steps({ x, y, toX, toY }: Run): Cut {
  const [wide, tall] = [toX - x, toY - y];
  if (Math.abs(tall) < 2) {
    const [l, r] = [Math.min(x, toX) - 4, Math.max(x, toX) + 4];
    return ["rust", `M${n(l)} ${n(y)}H${n(r)}V${n(y + 24)}Q${n((l + r) / 2)} ${n(y - 6)} ${n(l)} ${n(y + 24)}Z`];
  }
  const count = Math.max(4, Math.round(Math.abs(wide) / 10));
  const tread = range(count).map((i) => `V${n(y + (tall * (i + 1)) / count)}H${n(x + (wide * (i + 1)) / count)}`).join("");
  return [wide > 0 ? "rust" : "umber", `M${n(x)} ${n(y)}${tread}V${n(toY + 9)}L${n(x)} ${n(y + 9)}Z`];
}

/** A stair that winds up inside the wall, seen through a slot cut beside the windows. The same steps as between the towers. */
export function winding({ low, high, side }: Stair, { x, sills }: TowerPlace): Cut[] {
  const middle = x + side * (WALL / 2 - 14);
  const [foot, head] = [sills[low], sills[high] + 14];
  const runs = 2 * Math.round((foot - head - 16) / 50);
  const rise = (foot - head - 16) / runs;
  const flights = range(runs).map((i) => {
    const [from, to] = i % 2 ? [middle + 9, middle - 9] : [middle - 9, middle + 9];
    return steps({ x: from, y: foot - 6 - i * rise, toX: to, toY: foot - 6 - (i + 1) * rise })[1];
  });
  return [["umber", `M${n(middle - 11)} ${n(foot)}V${n(head + 9)}A11 11 0 0 1 ${n(middle + 11)} ${n(head + 9)}V${n(foot)}Z`], ["straw", flights.join("")]];
}

/** A bridge that passes behind every tower on its way: on arches when it is level, and as one long stair when it climbs. */
export function passage({ x, y, toX, toY }: Run): string {
  if (Math.abs(toY - y) > 2) return steps({ x: x - 8, y, toX: toX + 8, toY })[1];
  const long = toX - x + 16;
  const arches = Math.max(2, Math.round(long / 28));
  const a = long / arches;
  const at = (dx: number) => n(x - 8 + dx);
  const cut = range(arches).map((i) => `M${at(i * a + 3.5)} ${n(y + 34)}V${n(y + 8 + a / 2)}A${n(a / 2 - 3.5)} ${n(a / 2 - 3.5)} 0 0 1 ${at((i + 1) * a - 3.5)} ${n(y + 8 + a / 2)}V${n(y + 34)}Z`).join("");
  return `M${at(0)} ${n(y)}H${at(long)}V${n(y + 34)}H${at(0)}Z${cut}`;
}
