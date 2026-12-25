import "server-only";

import { createHash } from "node:crypto";
import type { LiveEvent, MarksChange, PageView, Place } from "@/lib/together/types";
import type { StoredCitadel, StoredPerson } from "../citadel/store";

const EMPTY_PLACE: Place = { part: null, at: null, writing: null };

export interface StreamListener {
  send(event: LiveEvent): void;
  close(): void;
}

export interface PreparedStream {
  /** Promotes the stream to active presence; returns false if the person left while reading. */
  activate(): boolean;
  disconnect(): void;
}

interface ActivePerson {
  place: Place;
  listeners: Set<StreamListener>;
  /** Streams listening while membership is checked, before showing presence or taking moves. */
  pending: Set<StreamListener>;
}

export interface TogetherHub {
  placeOf(citadelId: string, key: string): Place | null;
  prepare(citadelId: string, key: string, listener: StreamListener): PreparedStream;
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

function deliverTo(listeners: Iterable<StreamListener>, event: LiveEvent): void {
  for (const listener of [...listeners]) {
    try {
      listener.send(event);
    } catch {
      // Broken stream cleans itself up on cancel or abort.
    }
  }
}

function sendToOthers(room: Map<string, ActivePerson>, fromKey: string | null, event: LiveEvent): void {
  for (const [otherKey, person] of room.entries()) {
    if (otherKey === fromKey) continue;
    deliverTo(person.listeners, event);
    deliverTo(person.pending, event);
  }
}

function createHub(): TogetherHub {
  const rooms = new Map<string, Map<string, ActivePerson>>();

  const hub: TogetherHub = {
    placeOf(citadelId, key) {
      const person = rooms.get(citadelId)?.get(key);
      return person && person.listeners.size > 0 ? person.place : null;
    },

    prepare(citadelId, key, listener) {
      let room = rooms.get(citadelId);
      if (!room) {
        room = new Map();
        rooms.set(citadelId, room);
      }
      let person = room.get(key);
      if (!person) {
        person = { place: { ...EMPTY_PLACE }, listeners: new Set(), pending: new Set() };
        room.set(key, person);
      }
      person.pending.add(listener);

      let active = false;
      let disconnected = false;
      return {
        activate() {
          if (disconnected || active) return active;
          const currentRoom = rooms.get(citadelId);
          const currentPerson = currentRoom?.get(key);
          if (!currentRoom || currentPerson !== person || !person.pending.has(listener)) {
            return false;
          }
          person.pending.delete(listener);
          const arrived = person.listeners.size === 0;
          person.listeners.add(listener);
          active = true;
          if (arrived) {
            sendToOthers(currentRoom, key, { type: "place", key, place: person.place });
          }
          return true;
        },

        disconnect() {
          if (disconnected) return;
          disconnected = true;
          const currentRoom = rooms.get(citadelId);
          const currentPerson = currentRoom?.get(key);
          if (!currentRoom || currentPerson !== person) return;
          person.pending.delete(listener);
          const wasActive = person.listeners.delete(listener);
          if (person.listeners.size > 0) return;
          if (person.pending.size === 0) {
            currentRoom.delete(key);
            if (currentRoom.size === 0) {
              rooms.delete(citadelId);
              return;
            }
          }
          if (wasActive) {
            person.place = { ...EMPTY_PLACE };
            sendToOthers(currentRoom, key, { type: "place", key, place: null });
          }
        },
      };
    },

    connect(citadelId, key, listener) {
      const prepared = hub.prepare(citadelId, key, listener);
      prepared.activate();
      return prepared.disconnect;
    },

    move(citadelId, key, place) {
      const room = rooms.get(citadelId);
      const person = room?.get(key);
      if (!room || !person || person.listeners.size === 0) return false;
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
        if (!active || (active.listeners.size === 0 && active.pending.size === 0)) continue;
        const event: LiveEvent = { type: "page", view: pageViewFor(citadel, person) };
        deliverTo(active.listeners, event);
        deliverTo(active.pending, event);
      }
    },

    removePerson(citadelId, key) {
      const room = rooms.get(citadelId);
      const person = room?.get(key);
      if (!room || !person) return;
      // Remove before closing so the disconnect hook does not emit a stale place event.
      room.delete(key);
      if (room.size === 0) rooms.delete(citadelId);
      for (const listener of [...person.listeners, ...person.pending]) {
        try {
          listener.close();
        } catch {
          // Already closed.
        }
      }
    },
  };
  return hub;
}

// On globalThis so dev reloads and separately bundled routes share one live hub.
const shared = globalThis as typeof globalThis & { limnTogetherHub?: TogetherHub };

export function togetherHub(): TogetherHub {
  return (shared.limnTogetherHub ??= createHub());
}
