import "server-only";

import { createHash } from "node:crypto";
import type { LiveEvent, MarksChange, PageView, Place } from "@/lib/together/types";
import type { StoredCitadel, StoredPerson } from "../citadel/store";

const EMPTY_PLACE: Place = { part: null, at: null, writing: null };

export interface StreamListener {
  send(event: LiveEvent): void;
  close(): void;
}

interface ActivePerson {
  place: Place;
  listeners: Set<StreamListener>;
}

export interface TogetherHub {
  placeOf(citadelId: string, key: string): Place | null;
  connect(citadelId: string, key: string, listener: StreamListener): () => void;
  /** False when this person has no open stream, so there is nobody to move. */
  move(citadelId: string, key: string, place: Place): boolean;
  /** One person's change, to everybody with an open page, their own other tabs included. */
  broadcastMarks(citadelId: string, key: string, rev: number, change: MarksChange): void;
  broadcastPage(citadel: StoredCitadel): void;
  removePerson(citadelId: string, key: string): void;
}

/** A short identifier for one person in one citadel, safe to show to friends. */
export function personKey(citadelId: string, personHash: string): string {
  return createHash("sha256").update(`${citadelId}:${personHash}`).digest("hex").slice(0, 16);
}

/** Built field by field so neither the secret nor its hash can slip out. */
export function pageViewFor(citadel: StoredCitadel, me: StoredPerson): PageView {
  const hub = togetherHub();
  return {
    rev: citadel.rev ?? 0,
    bookId: citadel.bookId,
    me: {
      key: personKey(citadel.id, me.hash),
      name: me.name,
      tint: me.tint,
      highlights: me.marks?.highlights ?? [],
      notes: me.marks?.notes ?? [],
    },
    mates: citadel.people
      .filter((p) => p !== me)
      .sort((a, b) => a.tint - b.tint)
      .map((p) => {
        const key = personKey(citadel.id, p.hash);
        return {
          key,
          name: p.name,
          tint: p.tint,
          highlights: p.marks?.highlights ?? [],
          notes: p.marks?.notes ?? [],
          place: hub.placeOf(citadel.id, key),
        };
      }),
  };
}

function sendToOthers(room: Map<string, ActivePerson>, fromKey: string | null, event: LiveEvent): void {
  for (const [otherKey, person] of room.entries()) {
    if (otherKey === fromKey) continue;
    for (const listener of [...person.listeners]) {
      try {
        listener.send(event);
      } catch {
        // Broken stream cleans itself up on cancel or abort.
      }
    }
  }
}

function createHub(): TogetherHub {
  const rooms = new Map<string, Map<string, ActivePerson>>();

  return {
    placeOf(citadelId, key) {
      const person = rooms.get(citadelId)?.get(key);
      return person && person.listeners.size > 0 ? person.place : null;
    },

    connect(citadelId, key, listener) {
      let room = rooms.get(citadelId);
      if (!room) {
        room = new Map();
        rooms.set(citadelId, room);
      }
      let person = room.get(key);
      const arrived = !person;
      if (!person) {
        person = { place: { ...EMPTY_PLACE }, listeners: new Set() };
        room.set(key, person);
      }
      person.listeners.add(listener);
      if (arrived) {
        sendToOthers(room, key, { type: "place", key, place: person.place });
      }

      let disconnected = false;
      return () => {
        if (disconnected) return;
        disconnected = true;
        const currentRoom = rooms.get(citadelId);
        const currentPerson = currentRoom?.get(key);
        if (!currentRoom || !currentPerson) return;
        currentPerson.listeners.delete(listener);
        if (currentPerson.listeners.size > 0) return;
        currentRoom.delete(key);
        if (currentRoom.size === 0) {
          rooms.delete(citadelId);
          return;
        }
        sendToOthers(currentRoom, key, { type: "place", key, place: null });
      };
    },

    move(citadelId, key, place) {
      const room = rooms.get(citadelId);
      const person = room?.get(key);
      if (!room || !person) return false;
      person.place = place;
      sendToOthers(room, key, { type: "place", key, place });
      return true;
    },

    broadcastMarks(citadelId, key, rev, change) {
      const room = rooms.get(citadelId);
      if (room) sendToOthers(room, null, { type: "marks", key, rev, change });
    },

    broadcastPage(citadel) {
      const room = rooms.get(citadel.id);
      if (!room) return;
      for (const person of citadel.people) {
        const key = personKey(citadel.id, person.hash);
        const active = room.get(key);
        if (!active || active.listeners.size === 0) continue;
        const event: LiveEvent = { type: "page", view: pageViewFor(citadel, person) };
        for (const listener of [...active.listeners]) {
          try {
            listener.send(event);
          } catch {
            // Broken stream cleans itself up on cancel or abort.
          }
        }
      }
    },

    removePerson(citadelId, key) {
      const room = rooms.get(citadelId);
      const person = room?.get(key);
      if (!room || !person) return;
      // Remove before closing so the disconnect hook does not emit a stale place event.
      room.delete(key);
      if (room.size === 0) rooms.delete(citadelId);
      for (const listener of [...person.listeners]) {
        try {
          listener.close();
        } catch {
          // Already closed.
        }
      }
    },
  };
}

// On globalThis so dev reloads and separately bundled routes share one live hub.
const shared = globalThis as typeof globalThis & { limnTogetherHub?: TogetherHub };

export function togetherHub(): TogetherHub {
  return (shared.limnTogetherHub ??= createHub());
}
