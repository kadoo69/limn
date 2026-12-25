import { isDue, lightOf } from "@/lib/citadel/lamps";
import type { Plan } from "@/lib/citadel/types";
import { changeCount, readKept, watchKept } from "@/lib/client/citadelKept";
import { readBook, readShelf } from "@/lib/client/storage";
import night from "./art/night.json";

const WINDOWS: Record<string, Record<string, number[]>> = night.windows;

/** The ideas this reader has kept, in books of the shelf and in their own chapters. lit: whose window burns now. waiting: how many are to be recalled today. */
export interface KeptIdeas { lit: { bookId: string; nodeId: string }[]; waiting: number }
export const NONE: KeptIdeas = { lit: [], waiting: 0 };

const planOf = (bookId: string, ids: string[]): Plan => ({ bookId, joins: [], towers: [{ topicId: bookId, title: "", rooms: ids.map((nodeId) => ({ nodeId, title: "" })) }] });

export function keptIdeas(plans: Plan[], now: number): KeptIdeas {
  const lit: KeptIdeas["lit"] = [];
  let waiting = 0;
  for (const plan of plans) {
    const { rooms, lamps } = readKept(plan);
    for (const nodeId of Object.keys(rooms)) {
      const lamp = Object.hasOwn(lamps, nodeId) ? lamps[nodeId] : undefined;
      if (lightOf(lamp, now) !== "out") lit.push({ bookId: plan.bookId, nodeId });
      if (isDue(lamp, now)) waiting += 1;
    }
  }
  return { lit, waiting };
}

let seen: { at: number; kept: KeptIdeas } | null = null;
/** Read from this browser only, and read again only when something kept has changed. */
export function lookAtKept(): KeptIdeas {
  const at = changeCount();
  if (seen?.at !== at) {
    const shelf = Object.entries(WINDOWS).map(([bookId, windows]) => planOf(bookId, Object.keys(windows)));
    const own = readShelf().flatMap(({ id }) => { const book = readBook(id); return book ? [planOf(id, book.nodes.map((n) => n.id))] : []; });
    seen = { at, kept: keptIdeas([...shelf, ...own], Date.now()) };
  }
  return seen.kept;
}
export { watchKept };

const count = (n: number) => `${n} ${n === 1 ? "window is" : "windows are"}`;
/** The state of the reader's city in one line. */
export function cityWords({ lit, waiting }: KeptIdeas): string {
  if (lit.length === 0) return waiting === 0 ? "Your first window is still dark. One idea lights it." : `${count(waiting)} waiting for you in your city.`;
  return `${count(lit.length)} lit in your city.${waiting ? ` ${waiting} ${waiting === 1 ? "is" : "are"} waiting for you.` : ""}`;
}

/** At most this many are drawn. More would not be seen one by one. */
const MOST = 24;
/** Where those windows are in the picture. An idea of the reader's own chapter has no house there, so it lights one that is still dark. */
export function litPlaces({ lit }: KeptIdeas): number[][] {
  const drawn = lit.slice(0, MOST);
  const taken = new Set(drawn.map(({ nodeId }) => nodeId));
  const free = Object.values(WINDOWS).flatMap((book) => Object.entries(book).filter(([nodeId]) => !taken.has(nodeId)).map(([, at]) => at));
  return drawn.map(({ bookId, nodeId }, i) => WINDOWS[bookId]?.[nodeId] ?? free[(i * 37) % free.length]);
}
