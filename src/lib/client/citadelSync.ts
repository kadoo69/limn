import { at } from "@/lib/citadel/rooms";
import type { CitadelView, Lamps, Plan, Things } from "@/lib/citadel/types";
import { calls, Refused } from "./citadelCalls";
import { readKept, writeKept, type Kept } from "./citadelKept";
import { keepTogetherHighlights } from "./togetherKept";

/** offline: tried again soon. gone: the citadel is no longer there, or this reader is no longer in it. */
export type Trouble = "offline" | "gone" | null;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// This browser holds the only key, so what is here is the newest. Whatever differs from the server's copy is sent,
// and no list of waiting changes has to be kept.
const roomsToSend = (mine: Things, theirs: Things) =>
  Object.entries(mine.rooms).filter(([id, room]) => !same([room.object, room.words], [at(theirs.rooms, id)?.object, at(theirs.rooms, id)?.words]));

const lampsToSend = (mine: Things, theirs: Things): Lamps =>
  Object.fromEntries(Object.entries(mine.lamps).filter(([id, lamp]) => {
    const kept = at(theirs.lamps, id);
    return at(theirs.rooms, id) && !(kept && kept.gap === lamp.gap && kept.due === lamp.due && kept.glow === lamp.glow);
  }));

/** The server's copy fills in what is missing here and never replaces what is here. */
const together = (mine: Kept, theirs: Things): Kept => ({
  ...mine,
  rooms: { ...theirs.rooms, ...mine.rooms },
  lamps: { ...theirs.lamps, ...mine.lamps },
});

/** Puts a view from the server beside what the reader made, including anything made while it was on its way. */
export function settle(plan: Plan, view: CitadelView, secret: string) {
  const next = together(readKept(plan), view.me);
  const unsent = roomsToSend(next, view.me).length > 0 || Object.keys(lampsToSend(next, view.me)).length > 0;
  const remoteBook = view.bookId !== plan.bookId ? { bookId: view.bookId } : {};
  writeKept(plan, { ...next, unsent, shared: { id: view.id, secret, name: view.me.name, tint: view.me.tint, friends: view.friends, ...remoteBook } });
}

/** Back to a citadel alone, with everything of the reader's own still in it. */
export function goSolo(plan: Plan, back: Things) {
  const kept = readKept(plan);
  if (kept.shared) keepTogetherHighlights(plan.bookId, kept.shared.id);
  writeKept(plan, { ...together(kept, back), shared: null, unsent: false });
}

export const isGone = (error: unknown) => error instanceof Refused && [401, 403, 404].includes(error.status);
/** Trying the same thing again would get the same answer. */
const isPointless = (error: unknown) => error instanceof Refused && [400, 413].includes(error.status);

/** Keeps one shared citadel level with the server. Calls that come while it is busy become one more round. */
export function makeSync(plan: Plan, onTrouble: (trouble: Trouble) => void): () => Promise<void> {
  const refused = new Set<string>();
  let busy = false;
  let again = false;

  /** Sends one change, unless this very change was turned down before. A refusal does not hold up the rest. */
  async function send(change: unknown, view: CitadelView, call: () => Promise<CitadelView>): Promise<CitadelView> {
    const name = JSON.stringify(change);
    if (refused.has(name)) return view;
    try {
      return await call();
    } catch (error) {
      if (!isPointless(error)) throw error;
      refused.add(name);
      return view;
    }
  }

  async function round() {
    const { shared } = readKept(plan);
    if (!shared) return;
    const { id, secret } = shared;
    let view = await calls.read(id, secret);
    for (const [nodeId, room] of roomsToSend(readKept(plan), view.me)) {
      view = await send([nodeId, room], view, () => calls.putRoom(id, secret, nodeId, room));
    }
    const lamps = lampsToSend(readKept(plan), view.me);
    if (Object.keys(lamps).length > 0) view = await send(lamps, view, () => calls.putLamps(id, secret, lamps));
    // The reader may have left while this was on its way.
    if (readKept(plan).shared?.id === id) settle(plan, view, secret);
  }

  return async () => {
    again = true;
    if (busy) return;
    busy = true;
    try {
      while (again) {
        again = false;
        await round();
      }
      onTrouble(null);
    } catch (error) {
      onTrouble(isGone(error) && readKept(plan).shared ? "gone" : "offline");
    } finally {
      busy = false;
    }
  };
}
