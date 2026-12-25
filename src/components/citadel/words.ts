import type { SceneCitadel, SceneRoom } from "@/lib/citadel/types";
import { objectOf } from "./objects";

const an = (name: string) => `${/^[aeiou]|^hour/.test(name) ? "an" : "a"} ${name}`;
const FLOORS: Record<"en" | "hi", string[]> = {
  en: ["ground floor", "first floor", "second floor", "third floor", "fourth floor", "fifth floor"],
  hi: ["भूतल", "पहली मंज़िल", "दूसरी मंज़िल", "तीसरी मंज़िल", "चौथी मंज़िल", "पाँचवीं मंज़िल"],
};
export const floorName = (floor: number, lang: "en" | "hi" = "en") => FLOORS[lang][floor] ?? (lang === "hi" ? `मंज़िल ${floor}` : `floor ${floor}`);

function state({ open, object, lamps, read, title }: SceneRoom): string {
  // Only a window of a story has no name, because the name would tell what happens.
  if (!open) return title ? "Closed until you have read its line." : "Dark until you have read this scene.";
  if (read) return "You have read this scene.";
  const thing = objectOf(object);
  if (!thing) return "Open, with nothing in it yet.";
  const lit = lamps.filter((l) => l.lit === "bright").length;
  const light = lamps.length > 1 ? `${lit} of ${lamps.length} lamps are lit.` : lit ? "Your lamp is lit." : lamps[0]?.lit === "dim" ? "Your lamp is low." : "Your lamp is out.";
  return `${an(thing.name)[0].toUpperCase()}${an(thing.name).slice(1)} stands here. ${light}`;
}

/** Everything the citadel says, in one place, so it can be joined to the other languages. */
export const say = {
  citadel: (towers: SceneCitadel["towers"]) => `A citadel with ${towers.length} towers and ${towers.reduce((sum, t) => sum + t.rooms.length, 0)} rooms`,
  room: (room: SceneRoom, part: string, floor: number, lang: "en" | "hi" = "en") => `${room.title && `${room.title}. `}${part}, ${floorName(floor, lang)}. ${state(room)}`,
  where: (part: string, floor: number, lang: "en" | "hi" = "en") => `${part}, ${floorName(floor, lang)}`,
  object: (id: string | null) => { const thing = objectOf(id); return thing ? an(thing.name) : "nothing"; },
  turnOver: "Turn it over", turnBack: "Turn it back", stepBack: "Step back", had: "I had it", gone: "It had gone",
  page: (page: number | null) => (page === null ? "Open the line in the book" : `Open page ${page}`),
  empty: "Nothing stands here yet.",
  goIn: "Go in", begin: "Begin",
  lit: (lit: number, all: number) => `${lit} of ${all} windows lit`, ideas: (all: number) => `${all} windows to light`,
  house: (title: string, author: string, [lit, all]: [number, number], asleep: boolean) => `${title}${author && `, ${author}`}. ${asleep ? `${all} windows to light. Begin.` : `${lit} of ${all} windows lit. Go in.`}`, leave: "Leave the walk", done: "Done",
  gate: (count: number) => (count === 1 ? "One room to pass." : `${count} rooms to pass, from the ground up.`),
  how: "Look at what stands in the window. Say the idea to yourself, then turn it over.",
  end: "You have passed every room.", endHow: "A lamp that has gone out can be lit on the next walk.",
  palace: "Your books", all: "All your books", earlier: "Earlier parts", later: "Later parts", stretches: "Parts of the book", openGround: "Open ground", openGroundHow: "The next book you read will stand here.",
};
