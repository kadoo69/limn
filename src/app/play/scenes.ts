import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Scene } from "@/lib/types";

const FOLDER = path.join(process.cwd(), "data", "scenes");
const VOICES = path.join(process.cwd(), "data", "voices");

/** The scenes that open, read once at build time. A scene is listed only once its words are in data/scenes and its stage is drawn. */
export async function listScenes(): Promise<Scene[]> {
  "use cache";
  const names = (await readdir(FOLDER).catch(() => [] as string[])).filter((f) => f.endsWith(".json")).sort();
  return Promise.all(names.map(async (f) => withVoices(JSON.parse(await readFile(path.join(FOLDER, f), "utf8")) as Scene)));
}

/** A scene that was recorded brings its voices along. One that was not is spoken live. */
async function withVoices(scene: Scene): Promise<Scene> {
  const levels = await readFile(path.join(VOICES, `${scene.id}.json`), "utf8").then((t) => JSON.parse(t) as string[], () => []);
  return { ...scene, lines: scene.lines.map((line, i) => (levels[i] ? { ...line, clip: { src: `/voices/${scene.id}/${String(i).padStart(2, "0")}.mp3`, levels: levels[i] } } : line)) };
}
