import type { Piece, Tint } from "./cut";

/** A hundred units is the width of one page. x runs from the fold, z towards the reader, y up. */

/** A sheet that spans the fold and stands up as the pages part. */
export interface Layer { id?: string; pieces: Piece[]; z: number }

/** Something that stands on one page by its own foot. */
export interface Stand {
  id: string;
  /** The role this figure plays, so it can lean into its own lines. */
  role?: string;
  pieces: Piece[];
  x: number;
  z: number;
  y?: number;
  scale?: number;
  flip?: boolean;
  /** Where the arm turns, in the drawing's own units, and how far a loud voice moves it. */
  arm?: { at: [number, number]; swing: number };
  /** Turns all the time, in degrees a second, about its own 0,0. */
  spin?: number;
  /** Hung around a turning wheel, always upright. */
  seats?: { pieces: Piece[]; count: number; at: number };
  /** Stays folded away until a cue brings it up. */
  folded?: boolean;
}

export interface PopUp { layers: Layer[]; stands: Stand[] }

export type Mood = "dawn" | "day" | "gold" | "hearth" | "dusk";

export interface Cue {
  /** Turn to this pop-up. */
  page?: number;
  raise?: string[];
  fold?: string[];
  mood?: Mood;
}

export interface StageDef { cloth: Tint; emblem: Piece[]; popUps: PopUp[]; cues: Record<string, Cue> }

export interface StageState { page: number; mood: Mood; up: ReadonlySet<string> }

/** What the stage looks like at a line. Worked out from the start each time, so going back is always right. */
export function stateAt(def: StageDef, cues: (string | undefined)[], index: number): StageState {
  let page = 0;
  let mood: Mood = "day";
  const up = new Set(def.popUps.flatMap((p) => p.stands.filter((s) => !s.folded).map((s) => s.id)));
  for (const name of cues.slice(0, index + 1)) {
    const cue = name ? def.cues[name] : undefined;
    page = cue?.page ?? page;
    mood = cue?.mood ?? mood;
    cue?.raise?.forEach((id) => up.add(id));
    cue?.fold?.forEach((id) => up.delete(id));
  }
  return { page, mood, up };
}
