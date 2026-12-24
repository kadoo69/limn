import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Scene } from "@/lib/types";

const FOLDER = path.join(process.cwd(), "data", "scenes");

/** The scenes that open, read once at build time. A scene is listed only once its words are in data/scenes and its stage is drawn. */
export async function listScenes(): Promise<Scene[]> {
  "use cache";
  const names = (await readdir(FOLDER)).filter((f) => f.endsWith(".json")).sort();
  return Promise.all(names.map(async (f) => JSON.parse(await readFile(path.join(FOLDER, f), "utf8")) as Scene));
}
