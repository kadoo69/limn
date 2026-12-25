import { designOf, type Style } from "@/lib/client/city/design";
import type { Front, Tree } from "./grounds";
import type { Head } from "./openings";
import type { Roof } from "./roofs";
import type { Tone } from "./tones";

/** Which towers stand on a terrace: the ones in the middle, the ones at the ends, or none. */
export type Rise = "flat" | "centre" | "wings";

/** How one book's building is put together from the kit. The rooms are always the book's own. Only the look of the place is chosen here. */
export interface Recipe {
  rise: Rise;
  /** One roof for each tower, in order. They repeat when there are more towers. */
  roofs: Roof[];
  head: Head;
  /** The paper of the walls, the trim and the roofs. */
  walls: Tone[]; trim: Tone; top: Tone;
  front: Front;
  tree?: Tree;
  water?: boolean;
}

const RECIPES: Record<string, Recipe> = {
  /* A Roman villa: low tiled roofs, a pediment in the middle, a colonnade and cypresses. */
  "seneca-shortness-of-life": { rise: "centre", roofs: ["tiles", "pediment", "tiles"], head: "round", walls: ["cream"], trim: "straw", top: "rust", front: "columns", tree: "cypress" },
  /* A camp on the Danube, where the second book says it was written, and his column in Rome. */
  "marcus-aurelius-meditations": { rise: "centre", roofs: ["keep", "column", "keep"], head: "round", walls: ["straw"], trim: "clay", top: "clay", front: "merlons" },
  /* A town of workshops. */
  "adam-smith-division-of-labour": { rise: "flat", roofs: ["saw", "stack", "stack", "saw"], head: "low", walls: ["clay", "sand", "sand", "clay"], trim: "cream", top: "umber", front: "plain" },
  /* A house round a courtyard in the north of India: flat roofs to sleep on, and a pavilion to sit in. */
  "premchand-sahitya-ka-uddeshya": { rise: "wings", roofs: ["terrace", "pavilion", "pavilion", "terrace"], head: "cusped", walls: ["sand", "cream", "cream", "sand"], trim: "rust", top: "clay", front: "plain", tree: "round" },
  /* Bengal, with the bent roof that takes its name from there. */
  "tagore-nationalism": { rise: "centre", roofs: ["bangla", "bangla", "bangla"], head: "cusped", walls: ["straw", "cream", "straw"], trim: "umber", top: "rust", front: "columns", tree: "palm" },
  /* A plain house with a wide tiled roof and a veranda. */
  "gandhi-hind-swaraj": { rise: "flat", roofs: ["veranda", "veranda", "veranda"], head: "flat", walls: ["cream"], trim: "clay", top: "clay", front: "fence", tree: "round" },
  /* A cabin among pines, by the pond. */
  "thoreau-walden": { rise: "flat", roofs: ["cabin", "cabin", "cabin"], head: "flat", walls: ["clay", "straw", "clay"], trim: "umber", top: "umber", front: "fence", tree: "pine", water: true },
  /* A white wooden house in Concord, with two chimneys. */
  "emerson-self-reliance": { rise: "centre", roofs: ["gambrel", "gambrel", "gambrel"], head: "flat", walls: ["cream"], trim: "sand", top: "umber", front: "rails", tree: "round" },
  /* Philadelphia: brick gables, a rod against lightning on each, and the State House steeple. */
  "franklin-autobiography": { rise: "centre", roofs: ["rod", "steeple", "rod"], head: "low", walls: ["rust", "cream", "rust"], trim: "cream", top: "umber", front: "plain" },
  /* A great house of the first Elizabeth's time. */
  "bacon-essays": { rise: "centre", roofs: ["tudor", "turrets", "tudor"], head: "flat", walls: ["sand", "clay", "sand"], trim: "umber", top: "rust", front: "merlons" },
  /* A London terrace, with its chimney pots. */
  "mill-on-liberty": { rise: "flat", roofs: ["mansard", "mansard", "mansard"], head: "low", walls: ["straw", "sand", "straw"], trim: "cream", top: "dark", front: "rails" },
  /* Newington Green, where she kept a school: curved gables, and the school bell. */
  "wollstonecraft-rights-of-woman": { rise: "centre", roofs: ["curved", "cupola", "curved"], head: "round", walls: ["clay", "cream", "clay"], trim: "cream", top: "rust", front: "rails", tree: "round" },
  /* A college hall with its clock. */
  "william-james-habit": { rise: "centre", roofs: ["crested", "clock", "clock", "crested"], head: "pointed", walls: ["clay", "sand", "sand", "clay"], trim: "umber", top: "umber", front: "merlons" },
  /* Petersburg: tall fronts beside the water, and the needle of the Admiralty. */
  "dostoevsky-white-nights": { rise: "centre", roofs: ["fronts", "needle", "needle", "fronts"], head: "flat", walls: ["straw", "cream", "cream", "sand"], trim: "cream", top: "umber", front: "rails", water: true },
  /* A house in its park, with a pediment and rows of chimneys. */
  "austen-pride-and-prejudice": { rise: "centre", roofs: ["portico", "portico", "portico", "portico"], head: "flat", walls: ["cream", "sand", "sand", "cream"], trim: "straw", top: "umber", front: "columns", tree: "round" },
  /* A painter's house in London, with the north window of the studio at the top. */
  "wilde-dorian-gray": { rise: "wings", roofs: ["studio", "scrolled", "scrolled", "studio"], head: "low", walls: ["rust", "clay", "clay", "rust"], trim: "cream", top: "umber", front: "rails", tree: "round" },
  /* A town hall from Normandy, set down on a lawn beside the water. */
  "fitzgerald-great-gatsby": { rise: "wings", roofs: ["normandy", "mansion", "mansion", "mansion", "normandy"], head: "round", walls: ["cream", "sand", "cream", "sand", "cream"], trim: "straw", top: "umber", front: "columns", water: true },
  /* Old steep houses in Ingolstadt, and the garret with its light. */
  "shelley-frankenstein": { rise: "centre", roofs: ["steep", "garret", "garret", "steep"], head: "pointed", walls: ["clay", "sand", "sand", "clay"], trim: "umber", top: "umber", front: "merlons", tree: "pine" },
};

/** The roof beside the great one, for a book somebody added. */
const BESIDE: Record<Style, Roof> = { dome: "keep", eaves: "eaves", light: "tiles", mill: "cone", garden: "garden", vault: "vault", stave: "stave", cones: "cones", wind: "dome" };
const added = new Map<string, Recipe>();
/** A book somebody added has the same walls, windows and roofs here as in the city. */
function addedOf(bookId: string): Recipe {
  const known = added.get(bookId);
  if (known) return known;
  const { style, head, walls, roof, trim, edge, tree, rise } = designOf(bookId);
  const beside = BESIDE[style];
  const recipe: Recipe = { rise, roofs: [beside, style, beside], head, walls, trim, top: roof, front: ({ wall: "plain", teeth: "merlons", fence: "fence" } as const)[edge], tree };
  added.set(bookId, recipe);
  return recipe;
}

export const recipeOf = (bookId: string): Recipe => RECIPES[bookId] ?? addedOf(bookId);
