/** What a reader ties the next sitting to. Asked once, kept in this browser, and sent nowhere. */
export const TIMES = ["breakfast", "lunch", "dinner", "bed"] as const;
export type Time = (typeof TIMES)[number];
/** when: null for somebody who was asked and read on. day: the day of the answer. told: it has been said back to them. */
export interface ReadingTime { when: Time | null; day: string; told: boolean }

const KEY = "limn:reading-time";
/** The hours in which "after dinner" is true. From the first up to the second, over midnight where it has to be. */
const HOURS: Record<Time, [number, number]> = { breakfast: [5, 12], lunch: [12, 18], dinner: [18, 24], bed: [20, 5] };

export const dayOf = (now: Date) => [now.getFullYear(), now.getMonth() + 1, now.getDate()].join("-");

export function checkTime(raw: string | null): ReadingTime | null {
  try {
    const { when, day, told } = (JSON.parse(raw ?? "null") ?? {}) as Partial<ReadingTime>;
    if (typeof day !== "string" || (when !== null && !TIMES.some((t) => t === when))) return null;
    return { when: when ?? null, day, told: told === true };
  } catch {
    return null;
  }
}

/** The time to say back to somebody who has come on another day, at the hour they named. Once. */
export function timeToTell(kept: ReadingTime | null, now: Date): Time | null {
  if (!kept?.when || kept.told || kept.day === dayOf(now)) return null;
  const [from, to] = HOURS[kept.when];
  const hour = now.getHours();
  return (from < to ? hour >= from && hour < to : hour >= from || hour < to) ? kept.when : null;
}

export function readTime(): ReadingTime | null {
  try {
    return checkTime(localStorage.getItem(KEY));
  } catch {
    // Storage is blocked, so an answer could not be kept. Then nobody is asked.
    return { when: null, day: "", told: true };
  }
}

export function keepTime(time: ReadingTime) {
  try {
    localStorage.setItem(KEY, JSON.stringify(time));
  } catch {
    // Storage is full. The answer then lasts as long as the page.
  }
}
