import type { ProductTrace } from "@/lib/types";

/** What a call to Sarvam was made for. */
export type Job = "heard" | "followed" | "understood" | "marked" | "asked" | "spoke" | "translated" | "explained";
export interface Done { job: Job; call: ProductTrace }

/** The order they are listed in. */
export const JOBS: Job[] = ["heard", "followed", "understood", "marked", "asked", "spoke", "translated", "explained"];
/** Work that belongs to a new answer. Once a question has been asked, any of these starts the list again. */
const STARTS: Job[] = ["heard", "followed", "marked"];

export function addJobs(done: Done[], job: Job, calls: ProductTrace[]): Done[] {
  if (calls.length === 0) return done;
  const over = STARTS.includes(job) && done.some((d) => d.job === "asked" || d.job === "spoke");
  return [...(over ? [] : done), ...calls.map((call) => ({ job, call }))];
}
