import { readFile } from "node:fs/promises";
import path from "node:path";

export interface Accuracy { right: number; total: number; probes: number }

/** The measured result, if the evaluation has been run on this copy. Anything unexpected in the file shows nothing. */
export async function readAccuracy(): Promise<Accuracy | null> {
  "use cache";
  const text = await readFile(path.join(process.cwd(), "docs", "EVAL-RESULTS.md"), "utf8").catch(() => "");
  const all = /^\|\s*all\s*\|\s*(\d+)\/(\d+)/im.exec(text);
  const probes = /(\d+) cheat probes/i.exec(text);
  return all && probes ? { right: Number(all[1]), total: Number(all[2]), probes: Number(probes[1]) } : null;
}
