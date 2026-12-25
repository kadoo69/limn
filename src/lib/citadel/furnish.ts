import { topicsOf } from "@/lib/graph/topics";
import type { BookGraph } from "@/lib/types";
import { findPassage } from "@/lib/verify/grounding";

/*
 * What a book somebody added is furnished with: an object to suggest for each idea, and the stairs between ideas.
 * Sarvam may choose, and code checks every answer here. Whatever is missing or fails is chosen by code.
 */

/** Every paper object, with what it is good for. The model reads these words, and the plain choice looks for them in the idea. */
export const SENSES: Record<string, string> = {
  pin: "person place one man woman somebody self name individual मनुष्य व्यक्ति",
  hourglass: "time hour day year life late wait slow delay short age समय दिन वर्ष जीवन",
  key: "secret answer open solve cause reason discover method कारण उत्तर रहस्य",
  bridge: "join connect between link together across relation meet संबंध जोड़",
  scales: "weigh compare balance fair equal justice law price value measure न्याय तुलना मूल्य बराबर",
  seed: "grow begin small start learn child young plant root बीज आरंभ शुरू विकास",
  lantern: "light see understand know truth night dark reveal प्रकाश ज्ञान सत्य",
  boat: "travel river sea water carry journey trade leave नदी जल यात्रा",
  bell: "call warn sound hear alarm school signal speak आवाज़ चेतावनी",
  mirror: "reflect image same copy look self opinion दर्पण समान रूप",
  ladder: "step climb higher rise level stage improve progress order सीढ़ी चरण प्रगति",
  knot: "bind tie problem hard habit trouble conflict bond बंधन समस्या आदत",
  wheel: "turn repeat cycle machine work move motion again चक्र मशीन गति काम",
  door: "enter choose chance new change free leave अवसर नया परिवर्तन स्वतंत्र",
  compass: "direct guide aim purpose north map lead goal दिशा लक्ष्य उद्देश्य",
  feather: "light write word gentle easy bird poet शब्द लेखन कविता साहित्य",
  anchor: "hold stay firm steady rest safe keep stable स्थिर आधार",
  nest: "home family mother care shelter protect born घर परिवार माता",
  jug: "fill store pour drink food give share keep भोजन भरना",
  spool: "thread long line story make cloth weave process धागा कथा प्रक्रिया",
  shell: "protect outside hide hard inside skin cover layer रक्षा भीतर बाहर",
  mask: "false hide pretend seem appear lie cheat wrong झूठ भ्रम दिखावा",
  kite: "wind air fly play free high rise hope हवा आकाश आशा",
  crown: "king power rule state govern honour master best राजा शक्ति शासन",
};
const IDS = Object.keys(SENSES);

export interface Join { from: string; to: string; quote: string }
/** What came back from the model and passed every check. */
export interface Furnishing { joins: Join[]; objects: Record<string, string> }

/** The most ideas asked about at once. */
export const BATCH = 45;
/** The most stairs any of the thirteen samples has. */
const MOST = 15;
const mostJoins = (ideas: number) => Math.min(ideas, MOST);

const [SHORT, LONG] = [20, 400];

/** Keeps the joins that are between two ideas of this book, stand on words that are in it, and never lead round in a circle. */
export function checkJoins({ nodes, pages }: Pick<BookGraph, "pages"> & { nodes: { id: string }[] }, given: Join[]): Join[] {
  const ids = new Set(nodes.map((n) => n.id));
  const kept: Join[] = [];
  const leads = (from: string, to: string): boolean => from === to || kept.some((j) => j.from === from && leads(j.to, to));
  for (const { from, to, quote } of given) {
    if (kept.length >= mostJoins(ids.size)) break;
    if (!ids.has(from) || !ids.has(to) || leads(to, from) || kept.some((j) => j.from === from && j.to === to)) continue;
    if (quote.trim().length < SHORT || quote.length > LONG) continue;
    const found = findPassage(quote, pages);
    if (found?.exact) kept.push({ from, to, quote: found.text });
  }
  return kept;
}

/** True when the joins only follow the order the ideas are printed in, which tells a reader nothing. */
export function onlyInOrder(nodes: { id: string }[], joins: Join[]): boolean {
  const at = new Map(nodes.map((n, i) => [n.id, i]));
  const next = joins.filter(({ from, to }) => at.get(to)! - at.get(from)! === 1).length;
  return joins.length >= 5 && next / joins.length > 0.8;
}

/** Keeps the objects that are on our list, for ideas that are in this book. */
export function checkObjects(nodes: { id: string }[], given: { id: string; object: string }[]): Record<string, string> {
  const ids = new Set(nodes.map((n) => n.id));
  return Object.fromEntries(given.filter(({ id, object }) => ids.has(id) && Object.hasOwn(SENSES, object)).map(({ id, object }) => [id, object]));
}

const SENSED = new Map<string, string[]>();
for (const id of IDS) for (const sense of SENSES[id].split(" ")) SENSED.set(sense, [...(SENSED.get(sense) ?? []), id]);

/** How well each object suits an idea: a word of the idea begins like a word of the object. */
function suits(text: string): Map<string, number> {
  const senses = new Set<string>();
  for (const word of text.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []) {
    if (SENSED.has(word)) senses.add(word);
    for (let n = 4; n < word.length; n++) if (SENSED.has(word.slice(0, n))) senses.add(word.slice(0, n));
  }
  const by = new Map<string, number>();
  for (const sense of senses) for (const id of SENSED.get(sense)!) by.set(id, (by.get(id) ?? 0) + 1);
  return by;
}

/**
 * One object for every idea. What the model chose stands where it can. No part has the same object twice, and none
 * comes a second time in the book before all of them have been used.
 */
export function objectsFor(book: BookGraph, given: Record<string, string> = {}): Record<string, string> {
  const nodes = new Map(book.nodes.map((n) => [n.id, n]));
  const placed = new Set<string>();
  const parts = [...topicsOf(book).map((t) => t.nodeIds), book.nodes.map((n) => n.id)].map((ids) => ids.filter((id) => nodes.has(id) && !placed.has(id) && placed.add(id)));
  const used = new Map(IDS.map((id) => [id, 0]));
  const share = Math.ceil(book.nodes.length / IDS.length);
  const chosen: Record<string, string> = {};
  const take = (id: string, object: string, here: Set<string>) => { chosen[id] = object; here.add(object); used.set(object, used.get(object)! + 1); };
  const inPart = parts.map(() => new Set<string>());
  parts.forEach((ids, p) => ids.forEach((id) => {
    const object = Object.hasOwn(given, id) ? given[id] : undefined;
    if (object && used.has(object) && used.get(object)! < share && !inPart[p].has(object)) take(id, object, inPart[p]);
  }));
  // The rest begin at another place on the list in each book, so that two books do not look alike.
  const from = [...book.title].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 7) % IDS.length;
  const round = IDS.map((_, i) => IDS[(from + i * 7) % IDS.length]);
  parts.forEach((ids, p) => ids.forEach((id) => {
    if (chosen[id]) return;
    const node = nodes.get(id)!;
    const by = suits(`${node.title} ${node.keyMechanism} ${node.verbatimPassage}`);
    const free = round.filter((o) => !inPart[p].has(o));
    const least = Math.min(...(free.length ? free : round).map((o) => used.get(o)!));
    const open = (free.length ? free : round).filter((o) => used.get(o)! <= least);
    take(id, open.reduce((best, o) => ((by.get(o) ?? 0) > (by.get(best) ?? 0) ? o : best)), inPart[p]);
  }));
  return chosen;
}

/** The stairs: the ones that were checked, or else what the book's own map of ideas joins. */
export function joinsFor(book: BookGraph, given: Join[] = []): { from: string; to: string }[] {
  return given.length > 0 ? given : book.edges.slice(0, mostJoins(book.nodes.length));
}
