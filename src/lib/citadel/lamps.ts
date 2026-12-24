import type { Gap, Lamp, Light } from "./types";

const LONGER: Record<Gap, Gap> = { 1: 3, 3: 7, 7: 21, 21: 21 };

/** When the day this many days from now begins, on the clock of whoever runs it. The calendar minds the days that are 23 hours long. */
const startOfDay = (now: Date, days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days).getTime();

/** The lamp after the reader says "I had it" or "It had gone". */
export function recall(lamp: Lamp | undefined, had: boolean, now: Date): Lamp {
  const lit = lamp !== undefined && lamp.glow !== "out";
  // A forgotten lamp burns as low as a due one, so a friend who sees it cannot tell which it is.
  if (!had) return { gap: 1, due: startOfDay(now, 1), glow: lit ? "dim" : "out" };
  // Walking again before the day lights the lamp but keeps its date, or one evening of walking would pass for a month.
  if (lamp && now.getTime() < lamp.due) return { ...lamp, glow: "bright" };
  const gap = lit ? LONGER[lamp.gap] : 1;
  return { gap, due: startOfDay(now, gap), glow: "bright" };
}

export const isDue = (lamp: Lamp | undefined, now: number): boolean => !lamp || now >= lamp.due;

export function lightOf(lamp: Lamp | undefined, now: number): Light {
  if (!lamp) return "out";
  return lamp.glow === "bright" && isDue(lamp, now) ? "dim" : lamp.glow;
}
