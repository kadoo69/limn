import { WINDOW } from "./layout";
import { n } from "./tones";

/** How the top of a window is cut. Each one fills the same box, so every window in the place lines up. */
export type Head = "round" | "pointed" | "flat" | "low" | "cusped";

export function opening(head: Head, x: number, sill: number, by = 0): string {
  const [l, r, t] = [x - WINDOW.w / 2 - by, x + WINDOW.w / 2 + by, sill - WINDOW.h - by];
  const [w, foot] = [r - l, sill + by];
  const tops: Record<Head, string> = {
    round: `V${n(t + w / 2)}A${n(w / 2)} ${n(w / 2)} 0 0 1 ${n(r)} ${n(t + w / 2)}`,
    pointed: `V${n(t + w * 0.52)}Q${n(l)} ${n(t + w * 0.16)} ${n(x)} ${n(t)}Q${n(r)} ${n(t + w * 0.16)} ${n(r)} ${n(t + w * 0.52)}`,
    flat: `V${n(t)}H${n(r)}`,
    low: `V${n(t + w * 0.16)}Q${n(x)} ${n(t - w * 0.16)} ${n(r)} ${n(t + w * 0.16)}`,
    cusped: `V${n(t + w * 0.46)}A${n(w * 0.19)} ${n(w * 0.19)} 0 0 1 ${n(l + w * 0.2)} ${n(t + w * 0.2)}A${n(w * 0.21)} ${n(w * 0.21)} 0 0 1 ${n(x)} ${n(t)}A${n(w * 0.21)} ${n(w * 0.21)} 0 0 1 ${n(r - w * 0.2)} ${n(t + w * 0.2)}A${n(w * 0.19)} ${n(w * 0.19)} 0 0 1 ${n(r)} ${n(t + w * 0.46)}`,
  };
  return `M${n(l)} ${n(foot)}${tops[head]}V${n(foot)}Z`;
}
