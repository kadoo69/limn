/** One heading as the PDF records it. `down` is how far down its page it sits, from 0 at the top to 1. */
export interface OutlineItem { title: string; page: number; down: number; children: OutlineItem[] }

/** One line of a contents page, with the pages it covers. */
export interface Entry { id: string; title: string; from: number; to: number; children: Entry[] }

/** A heading above this line starts its page, so the part before it ended on the page before. */
const TOP_OF_PAGE = 0.2;

interface Place { page: number; down: number }

function lastPageBefore(next: Place): number {
  return next.down <= TOP_OF_PAGE ? next.page - 1 : next.page;
}

function entries(items: OutlineItem[], end: Place, path: string): Entry[] {
  return items.map((item, i) => {
    const after = items.slice(i + 1).find((other) => other.page > item.page || (other.page === item.page && other.down >= item.down));
    const next = after ?? end;
    const id = path ? `${path}.${i}` : String(i);
    return {
      id,
      title: item.title,
      from: item.page,
      to: Math.max(item.page, lastPageBefore(next)),
      children: entries(item.children, next, id),
    };
  });
}

/** Turns the outline into a contents page. Empty when the outline is too thin to choose from. */
export function contentsOf(items: OutlineItem[], pages: number): Entry[] {
  let top = items;
  // Many files put everything under one line that repeats the book's title.
  while (top.length === 1 && top[0].children.length > 1) top = top[0].children;
  if (top.length < 2) return [];
  return entries(top, { page: pages + 1, down: 0 }, "");
}
