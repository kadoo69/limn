import { aheadOf, type Spot } from "@/lib/client/ahead";
import type { Mate } from "@/lib/together/types";
import type { CompanyState } from "./company";

/** Where a friend is, told from where the reader is: on the same page, further on in the book, or earlier. */
export type Way = "same" | "on" | "earlier";
/** One friend at the moment the reader asked. spot: null when they are not on a page. */
export interface Whereabouts { key: string; name: string; tint: number; here: boolean; spot: { at: string; page: number; way: Way | null; line: string } | null }

export function whereIs({ key, name, tint, place }: Mate, spots: Map<string, Spot>, cells: Map<string, string[]>, here: string | null): Whereabouts {
  const spot = place?.at ? spots.get(place.at) : undefined;
  if (!place?.at || !spot) return { key, name, tint, here: place !== null, spot: null };
  const own = here === null ? undefined : spots.get(here);
  const way = !own ? null : own.page === spot.page ? "same" : spot.nth > own.nth ? "on" : "earlier";
  const cut = place.at.lastIndexOf("/");
  return { key, name, tint, here: true, spot: { at: place.at, page: spot.page, way, line: cells.get(place.at.slice(0, cut))?.[Number(place.at.slice(cut + 1))]?.trim() ?? "" } };
}

/** Friends' notes that are still folded. missed: one that came to a page the reader had already read, which reading on would never meet. */
export function notesWaiting({ mates, opened, landed }: Pick<CompanyState, "mates" | "opened" | "landed">, spots: Map<string, Spot>, here: string | null) {
  const folded = mates.flatMap((m) => m.notes.filter((n) => !opened.includes(n.id)).map((n) => ({ id: n.id, at: n.at, name: m.name })));
  const nth = (at: string | null) => (at === null ? undefined : spots.get(at)?.nth) ?? -1;
  return { ahead: aheadOf(spots, folded, here), missed: folded.find((n) => landed.includes(n.id) && spots.has(n.at) && nth(n.at) <= nth(here)) ?? null };
}
