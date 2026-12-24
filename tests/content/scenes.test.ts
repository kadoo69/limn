import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { STAGES } from "@/lib/client/stage/stages";
import { STAGE_VOICES } from "@/lib/stageVoices";
import type { Scene } from "@/lib/types";

const FOLDER = path.join(process.cwd(), "data", "scenes");
const scenes = readdirSync(FOLDER).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(FOLDER, f), "utf8")) as Scene);

/** Spaces, line ends, the shape of quote marks and dashes, and Gutenberg's underscores for italics are printing, not words. */
const even = (text: string) => text.replace(/_/g, "").replace(/[“”"]/g, '"').replace(/[‘’']/g, "'").replace(/--|—/g, "—").replace(/\s+/g, " ").trim();

describe.each(scenes.map((s) => [s.id, s] as const))("scene %s", (id, scene) => {
  it("is the author's own words, in the author's order", () => {
    const source = even(readFileSync(path.join(FOLDER, "sources", `${id}.txt`), "utf8"));
    let from = 0;
    for (const line of scene.lines) {
      const at = source.indexOf(even(line.text), from);
      expect(at, `"${line.text}" is not in the source after the line before it`).toBeGreaterThanOrEqual(0);
      from = at + 1;
    }
  });

  it("is acted without changing a word", () => {
    const { names, says } = JSON.parse(readFileSync(path.join(process.cwd(), "data", "performances", `${id}.json`), "utf8")) as { names: Record<string, string>; says: string[] };
    // Only these tags are known to Sarvam's latest TTS model. Any other would be read aloud.
    // Checked where the recordings are made.
    expect(plain).toEqual(scene.lines.map((l) => l.text));
    for (const say of says) expect(say.length).toBeLessThanOrEqual(500);
  });

  it("casts real voices and only asks the stage for things it can do", () => {
    const stage = STAGES[scene.stage];
    const roles = new Set(["narrator", ...scene.cast.map((r) => r.id)]);
    for (const voice of [scene.narrator.voice, ...scene.cast.map((r) => r.voice)]) expect(STAGE_VOICES).toContain(voice);
    for (const line of scene.lines) {
      expect(roles).toContain(line.who);
      if (line.cue) expect(Object.keys(stage.cues)).toContain(line.cue);
    }
    const figures = stage.popUps.flatMap((p) => p.stands.map((s) => s.id));
    for (const cue of Object.values(stage.cues)) for (const name of [...(cue.raise ?? []), ...(cue.fold ?? [])]) expect(figures).toContain(name);
  });
});
