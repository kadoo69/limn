import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";

/** Where in the palace the reader is. All of it is in the address, so any place can be opened, reloaded and left with the back button. */
export interface Way {
  example: boolean;
  bookId: string | null;
  /** The id in a friend's link. */
  link: string | null;
  room: string | null;
  view: "walk" | "friends" | null;
  /** The reader came straight from the page they were reading. */
  fromPage: boolean;
  /** Only the picture, with no words on it, and the windows that are lit in it. For taking a photograph of the example. */
  picture: string[] | null;
}

const ROOT = "/palace";

function read(path: string, query: URLSearchParams): Way {
  const parts = path.split("/").slice(2).filter(Boolean).map(decodeURIComponent);
  const example = parts[0] === "example";
  const link = parts[0] === "with" ? (parts[1] ?? "") : null;
  return {
    example, link, bookId: link === null ? (parts[example ? 1 : 0] ?? null) : null, room: query.get("room"),
    view: query.has("walk") ? "walk" : query.has("friends") ? "friends" : null, fromPage: query.has("from"),
    picture: query.has("picture") ? (query.get("lit") ?? "").split(",").filter(Boolean) : null,
  };
}

export function useWay(): Way {
  const now = `${usePathname()}?${useSearchParams()}`;
  const [address, keep] = useState(now);
  // Next keeps this page alive behind the one that comes after it. There it stays where it was.
  if (now !== address && now.startsWith(ROOT)) keep(now);
  const [path, query] = (now.startsWith(ROOT) ? now : address).split("?");
  return read(path, new URLSearchParams(query));
}

export const cityPath = (example: boolean) => (example ? `${ROOT}/example` : ROOT);
export const bookPath = (example: boolean, bookId: string) => `${cityPath(example)}/${encodeURIComponent(bookId)}`;
export const roomPath = (example: boolean, bookId: string, nodeId: string) => `${bookPath(example, bookId)}?room=${encodeURIComponent(nodeId)}`;
export const linkPath = (id: string) => `${ROOT}/with/${id}`;

interface Step { limnFrom?: string }

/** Goes further in. Next follows an address that is changed this way at once, without asking the server. */
export const goIn = (to: string) => history.pushState({ limnFrom: location.pathname + location.search } satisfies Step, "", to);

/** Back to where the reader was, whichever place that is. If the address led straight here, it is the place around this one. */
export function goBack(around: string) {
  if ((history.state as Step | null)?.limnFrom !== undefined) history.back();
  else history.replaceState({}, "", around);
}

/** Goes out again. If the reader came in from there it is the same step back, so the way behind them never grows. */
export function goOut(to: string) {
  if ((history.state as Step | null)?.limnFrom === to) history.back();
  else history.replaceState({}, "", to);
}
