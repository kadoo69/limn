import { seedOf } from "./seed";

/*
 * The look of a book somebody added. It comes from its id and nothing else, so the same book is always the same building.
 * None of these places is among the thirteen books that come with the app.
 */

/** An observatory, a tower of eaves, a lighthouse, a windmill, hanging gardens, a glass hall, a stave hall, stone cones, and wind towers. */
export const STYLES = ["dome", "eaves", "light", "mill", "garden", "vault", "stave", "cones", "wind"] as const;
export type Style = (typeof STYLES)[number];
type Tone = "cream" | "sand" | "straw" | "clay" | "rust" | "umber";

export interface Design {
  style: Style; seed: number;
  head: "round" | "pointed" | "flat" | "cusped" | "low";
  walls: [Tone, Tone, Tone]; roof: "rust" | "umber" | "clay"; trim: "cream" | "straw";
  edge: "wall" | "teeth" | "fence";
  tree: "cypress" | "pine" | "round";
  rise: "flat" | "centre" | "wings";
}

const HEADS: Record<Style, Design["head"][]> = {
  dome: ["round", "low"], eaves: ["flat", "round"], light: ["flat", "low"], mill: ["low", "round"], garden: ["round", "cusped"],
  vault: ["round", "pointed"], stave: ["pointed", "flat"], cones: ["round", "low"], wind: ["cusped", "pointed"],
};
const TREES: Record<Style, Design["tree"]> = { dome: "round", eaves: "pine", light: "pine", mill: "round", garden: "cypress", vault: "round", stave: "pine", cones: "cypress", wind: "cypress" };
const PAPERS: Pick<Design, "walls" | "roof" | "trim">[] = [
  { walls: ["cream", "sand", "cream"], roof: "rust", trim: "straw" },
  { walls: ["clay", "straw", "sand"], roof: "umber", trim: "cream" },
  { walls: ["rust", "clay", "rust"], roof: "umber", trim: "cream" },
  { walls: ["straw", "cream", "clay"], roof: "rust", trim: "cream" },
  { walls: ["sand", "rust", "straw"], roof: "umber", trim: "cream" },
  { walls: ["cream", "straw", "sand"], roof: "clay", trim: "straw" },
];

/** One of a list, by the book. Each salt asks another question of the same seed. */
export const pick = <T>(list: readonly T[], seed: number, salt: number): T => list[(((seed + 1) * (salt * 7919 + 104729)) % 99991) % list.length];

export const styleOf = (bookId: string): Style => STYLES[seedOf(bookId) % STYLES.length];

export function designOf(bookId: string): Design {
  const seed = seedOf(bookId);
  const style = styleOf(bookId);
  return {
    style, seed, ...pick(PAPERS, seed, 1), head: pick(HEADS[style], seed, 2), tree: TREES[style],
    edge: pick(["wall", "teeth", "fence"] as const, seed, 3), rise: pick(["centre", "flat", "wings"] as const, seed, 4),
  };
}
