import "server-only";

import { createHash, randomBytes } from "node:crypto";
import type { Highlight, LiveEvent, MarksChange, PageNote, PageView, Place } from "@/lib/together/types";
import { assertSharingAvailable, type StoredCitadel, type StoredPerson } from "../citadel/store";
import { createPubSubParser, redisCommand, redisConfig, redisSubscribe, type RedisConfig } from "../redis";

const EMPTY_PLACE: Place = { part: null, at: null, writing: null };
const EMPTY_PLACE_JSON = JSON.stringify(EMPTY_PLACE);
const PRESENCE_TTL_MS = 40_000;
const PRESENCE_HASH_TTL_SEC = 90;
const MAX_SEEN_IDS = 256;
const SUB_BASE_BACKOFF_MS = 250;
const SUB_MAX_BACKOFF_MS = 5_000;

export interface StreamListener {
  send(event: LiveEvent): void;
  close(): void;
}

export interface LiveConnection {
  refresh(): Promise<void>;
  disconnect(): Promise<void>;
}

export interface PreparedStream extends LiveConnection {
  /** Promotes the stream to active presence; returns false if the person left while reading. */
  activate(): Promise<boolean>;
}

export interface TogetherHub {
  placesOf(citadelId: string): Promise<Map<string, Place>>;
  prepare(citadelId: string, key: string, listener: StreamListener): Promise<PreparedStream>;
  connect(citadelId: string, key: string, listener: StreamListener): Promise<LiveConnection>;
  /** False when this person has no open stream, so there is nobody to move. */
  move(citadelId: string, key: string, place: Place): Promise<boolean>;
  /** One person's change, to everybody with an open page, their own other tabs included. */
  broadcastMarks(citadelId: string, key: string, rev: number, change: MarksChange): Promise<void>;
  broadcastPage(citadel: StoredCitadel): Promise<void>;
  removePerson(citadelId: string, key: string): Promise<void>;
}

/** A short identifier for one person in one citadel, safe to show to friends. */
export function personKey(citadelId: string, personHash: string): string {
  return createHash("sha256").update(`${citadelId}:${personHash}`).digest("hex").slice(0, 16);
}

/** Built field by field so neither the secret nor its hash can slip out. */
export async function pageViewFor(
  citadel: StoredCitadel,
  me: StoredPerson,
  knownPlaces?: ReadonlyMap<string, Place>,
): Promise<PageView> {
  const places = knownPlaces ?? (await togetherHub().placesOf(citadel.id));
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
          place: places.get(key) ?? null,
        };
      }),
  };
}

function safeSend(listener: StreamListener, event: LiveEvent): void {
  try {
    listener.send(event);
  } catch {
    // Broken stream cleans itself up on cancel or abort.
  }
}

function safeClose(listener: StreamListener): void {
  try {
    listener.close();
  } catch {
    // Already closed.
  }
}

function deliverTo(listeners: Iterable<StreamListener>, event: LiveEvent): void {
  for (const listener of [...listeners]) safeSend(listener, event);
}

// ---- Single-process in-memory hub (used when Upstash env vars are not set).

interface ActivePerson {
  place: Place;
  listeners: Set<StreamListener>;
  /** Streams listening while membership is checked, before showing presence or taking moves. */
  pending: Set<StreamListener>;
}

function sendToOthersLocal(room: Map<string, ActivePerson>, fromKey: string | null, event: LiveEvent): void {
  for (const [otherKey, person] of room.entries()) {
    if (otherKey === fromKey) continue;
    deliverTo(person.listeners, event);
    deliverTo(person.pending, event);
  }
}

function createLocalHub(): TogetherHub {
  const rooms = new Map<string, Map<string, ActivePerson>>();

  const hub: TogetherHub = {
    async placesOf(citadelId) {
      const out = new Map<string, Place>();
      const room = rooms.get(citadelId);
      if (!room) return out;
      for (const [key, person] of room.entries()) {
        if (person.listeners.size > 0) out.set(key, person.place);
      }
      return out;
    },

    async prepare(citadelId, key, listener) {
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
        async activate() {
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
            sendToOthersLocal(currentRoom, key, { type: "place", key, place: person.place });
          }
          return true;
        },

        async refresh() {},

        async disconnect() {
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
            sendToOthersLocal(currentRoom, key, { type: "place", key, place: null });
          }
        },
      };
    },

    async connect(citadelId, key, listener) {
      const prepared = await hub.prepare(citadelId, key, listener);
      await prepared.activate();
      return prepared;
    },

    async move(citadelId, key, place) {
      const room = rooms.get(citadelId);
      const person = room?.get(key);
      if (!room || !person || person.listeners.size === 0) return false;
      person.place = place;
      sendToOthersLocal(room, key, { type: "place", key, place });
      return true;
    },

    async broadcastMarks(citadelId, key, rev, change) {
      const room = rooms.get(citadelId);
      if (room) sendToOthersLocal(room, null, { type: "marks", key, rev, change });
    },

    async broadcastPage(citadel) {
      const room = rooms.get(citadel.id);
      if (!room) return;
      const places = await hub.placesOf(citadel.id);
      for (const person of citadel.people) {
        const key = personKey(citadel.id, person.hash);
        const active = room.get(key);
        if (!active || (active.listeners.size === 0 && active.pending.size === 0)) continue;
        const event: LiveEvent = { type: "page", view: await pageViewFor(citadel, person, places) };
        deliverTo(active.listeners, event);
        deliverTo(active.pending, event);
      }
    },

    async removePerson(citadelId, key) {
      const room = rooms.get(citadelId);
      const person = room?.get(key);
      if (!room || !person) return;
      // Remove before closing so the disconnect hook does not emit a stale place event.
      room.delete(key);
      if (room.size === 0) rooms.delete(citadelId);
      for (const listener of [...person.listeners, ...person.pending]) safeClose(listener);
    },
  };
  return hub;
}

// ---- Multi-process Redis hub (Upstash REST commands + SSE pub/sub).
//
// Command budget per reader per hour (500,000 free commands / month):
// - Stream rollovers (every 240 s = 15/hr): 15 * (HGET + HGETALL + connect EVAL + disconnect EVAL) = 60,
//   plus up to 15 SUBSCRIBE if sole listener on a process -> ~75 commands/hr.
// - Keep-alive refreshes (every 15 s = 240/hr): 1 EVAL each (refreshes ts + sweeps dead >40 s entries) -> 240/hr.
// - Places / moving (PUT /place, sent when the reader has rested at a line, at most every 4 s, and only when visible with a friend present):
//   1 EVAL per move (checks presence, updates place, publishes; rate limit stays in memory).
//   At a reading pace of 1 sentence per 12 s (~300 moves/hr) -> 300/hr (+ ~300 pub/sub deliveries on 1 peer process).
// - Marks (~20 highlights/notes/hr): 20 * (HMGET + CAS EVAL + PUBLISH) = 60/hr (+ ~20 deliveries on 1 peer process).
// Total: ~675 commands/reader/hr (~1,000/hr counting peer pub/sub delivery; ~315/hr when reading alone),
// leaving ~500 reader-hours/month within the 500,000 free tier.

const PRESENCE_CONNECT_SCRIPT = `-- pres-connect
local all = redis.call("HGETALL", KEYS[1])
local prefix = ARGV[2]
local cutoff = tonumber(ARGV[4])
local place = ARGV[5]
local arrived = 1
for i = 1, #all, 2 do
  local f = all[i]
  local v = all[i + 1]
  if string.sub(f, 1, #prefix) == prefix then
    local sep = string.find(v, ":", 1, true)
    local ts = sep and tonumber(string.sub(v, 1, sep - 1)) or 0
    if ts >= cutoff then
      arrived = 0
      place = string.sub(v, sep + 1)
    end
  end
end
redis.call("HSET", KEYS[1], ARGV[1], ARGV[3] .. ":" .. place)
redis.call("EXPIRE", KEYS[1], tonumber(ARGV[6]))
if arrived == 1 then
  redis.call("PUBLISH", ARGV[7], ARGV[8])
end
return { arrived, place }`;

const PRESENCE_REFRESH_SCRIPT = `-- pres-refresh
local cur = redis.call("HGET", KEYS[1], ARGV[1])
if cur then
  local sep = string.find(cur, ":", 1, true)
  local place = sep and string.sub(cur, sep + 1) or '{"part":null,"at":null,"writing":null}'
  redis.call("HSET", KEYS[1], ARGV[1], ARGV[2] .. ":" .. place)
  redis.call("EXPIRE", KEYS[1], tonumber(ARGV[4]))
end
local all = redis.call("HGETALL", KEYS[1])
local cutoff = tonumber(ARGV[3])
local alive = {}
local staleFields = {}
local staleKeys = {}
for i = 1, #all, 2 do
  local f = all[i]
  local v = all[i + 1]
  local ksep = string.find(f, ":", 1, true)
  local pkey = ksep and string.sub(f, 1, ksep - 1) or ""
  local vsep = string.find(v, ":", 1, true)
  local ts = vsep and tonumber(string.sub(v, 1, vsep - 1)) or 0
  if ts >= cutoff then
    alive[pkey] = true
  else
    table.insert(staleFields, f)
    staleKeys[pkey] = true
  end
end
for i = 1, #staleFields do
  redis.call("HDEL", KEYS[1], staleFields[i])
end
local gone = {}
for pkey, _ in pairs(staleKeys) do
  if string.match(pkey, "^[0-9a-f]+$") and not alive[pkey] then
    table.insert(gone, pkey)
    local msgId = ARGV[7] .. "-" .. pkey
    local payload = '{"id":"' .. msgId .. '","origin":"' .. ARGV[6] .. '","kind":"event","event":{"type":"place","key":"' .. pkey .. '","place":null}}'
    redis.call("PUBLISH", ARGV[5], payload)
  end
end
return gone`;

const PRESENCE_DISCONNECT_SCRIPT = `-- pres-disconnect
local existed = redis.call("HDEL", KEYS[1], ARGV[1])
if existed == 0 then
  return 0
end
local all = redis.call("HGETALL", KEYS[1])
local prefix = ARGV[2]
local cutoff = tonumber(ARGV[3])
for i = 1, #all, 2 do
  local f = all[i]
  local v = all[i + 1]
  if string.sub(f, 1, #prefix) == prefix then
    local sep = string.find(v, ":", 1, true)
    local ts = sep and tonumber(string.sub(v, 1, sep - 1)) or 0
    if ts >= cutoff then
      return 0
    end
  end
end
redis.call("PUBLISH", ARGV[4], ARGV[5])
return 1`;

const PRESENCE_MOVE_SCRIPT = `-- pres-move
local all = redis.call("HGETALL", KEYS[1])
local prefix = ARGV[1]
local cutoff = tonumber(ARGV[2])
local found = 0
for i = 1, #all, 2 do
  local f = all[i]
  local v = all[i + 1]
  if string.sub(f, 1, #prefix) == prefix then
    local sep = string.find(v, ":", 1, true)
    local ts = sep and tonumber(string.sub(v, 1, sep - 1)) or 0
    if ts >= cutoff then
      found = 1
      redis.call("HSET", KEYS[1], f, tostring(ts) .. ":" .. ARGV[3])
    end
  end
end
if found == 1 then
  redis.call("PUBLISH", ARGV[4], ARGV[5])
end
return found`;

const PRESENCE_REMOVE_SCRIPT = `-- pres-remove
local keys = redis.call("HKEYS", KEYS[1])
local prefix = ARGV[1]
for i = 1, #keys do
  if string.sub(keys[i], 1, #prefix) == prefix then
    redis.call("HDEL", KEYS[1], keys[i])
  end
end
redis.call("PUBLISH", ARGV[2], ARGV[3])
return 1`;

interface PagePerson {
  key: string;
  name: string;
  tint: number;
  highlights: Highlight[];
  notes: PageNote[];
}

type HubMessage =
  | { id: string; origin: string; kind: "event"; event: LiveEvent }
  | { id: string; origin: string; kind: "page"; rev: number; bookId: string; people: PagePerson[] }
  | { id: string; origin: string; kind: "remove"; key: string };

interface LocalConnEntry {
  connId: string;
  listener: StreamListener;
  removed: boolean;
}

interface RedisRoom {
  people: Map<string, Set<LocalConnEntry>>;
  seenSet: Set<string>;
  seenOrder: string[];
  subGen: number;
  subController: AbortController | null;
  subReady: Promise<void> | null;
  retryTimer: ReturnType<typeof setTimeout> | undefined;
}

const presenceKeyOf = (citadelId: string) => `limn:pres:${citadelId}`;
const channelOf = (citadelId: string) => `limn:ch:${citadelId}`;
const newId = () => randomBytes(8).toString("hex");

function parsePlace(raw: string): Place {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return { ...EMPTY_PLACE };
    const r = parsed as Record<string, unknown>;
    return {
      part: typeof r.part === "string" ? r.part : null,
      at: typeof r.at === "string" ? r.at : null,
      writing: typeof r.writing === "string" ? r.writing : null,
    };
  } catch {
    return { ...EMPTY_PLACE };
  }
}

function parsePresenceEntries(raw: unknown, now: number): Map<string, Place> {
  const best = new Map<string, { ts: number; place: Place }>();
  if (!Array.isArray(raw)) return new Map();
  const cutoff = now - PRESENCE_TTL_MS;
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const field = raw[i];
    const value = raw[i + 1];
    if (typeof field !== "string" || typeof value !== "string") continue;
    const keySep = field.indexOf(":");
    const valSep = value.indexOf(":");
    if (keySep <= 0 || valSep <= 0) continue;
    const key = field.slice(0, keySep);
    const ts = Number(value.slice(0, valSep));
    if (!Number.isFinite(ts) || ts < cutoff) continue;
    const prev = best.get(key);
    if (!prev || ts >= prev.ts) {
      best.set(key, { ts, place: parsePlace(value.slice(valSep + 1)) });
    }
  }
  const out = new Map<string, Place>();
  for (const [key, entry] of best.entries()) out.set(key, entry.place);
  return out;
}

function parseHubMessage(raw: string): HubMessage | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const r = parsed as Record<string, unknown>;
    if (typeof r.id !== "string" || typeof r.origin !== "string" || typeof r.kind !== "string") return null;
    if (r.kind === "event" && typeof r.event === "object" && r.event !== null) {
      return parsed as HubMessage;
    }
    if (r.kind === "page" && typeof r.rev === "number" && typeof r.bookId === "string" && Array.isArray(r.people)) {
      return parsed as HubMessage;
    }
    if (r.kind === "remove" && typeof r.key === "string") {
      return parsed as HubMessage;
    }
    return null;
  } catch {
    return null;
  }
}

function markSeen(room: RedisRoom, id: string): boolean {
  if (room.seenSet.has(id)) return false;
  room.seenSet.add(id);
  room.seenOrder.push(id);
  if (room.seenOrder.length > MAX_SEEN_IDS) {
    const oldest = room.seenOrder.shift();
    if (oldest !== undefined) room.seenSet.delete(oldest);
  }
  return true;
}

function roomListenerCount(room: RedisRoom): number {
  let count = 0;
  for (const entries of room.people.values()) count += entries.size;
  return count;
}

function sendEventLocal(room: RedisRoom, event: LiveEvent): void {
  for (const [person, entries] of room.people.entries()) {
    if (event.type === "place" && person === event.key) continue;
    for (const entry of [...entries]) safeSend(entry.listener, event);
  }
}

function buildPageView(
  rev: number,
  bookId: string,
  people: PagePerson[],
  myKey: string,
  places: ReadonlyMap<string, Place>,
): PageView | null {
  const me = people.find((p) => p.key === myKey);
  if (!me) return null;
  return {
    rev,
    bookId,
    me,
    mates: people
      .filter((p) => p.key !== myKey)
      .sort((a, b) => a.tint - b.tint)
      .map((p) => ({ ...p, place: places.get(p.key) ?? null })),
  };
}

export function createRedisHub(config: RedisConfig): TogetherHub {
  const instanceId = newId();
  const rooms = new Map<string, RedisRoom>();

  function teardownRoom(citadelId: string, room: RedisRoom): void {
    if (rooms.get(citadelId) !== room) return;
    room.subGen += 1;
    if (room.retryTimer !== undefined) {
      clearTimeout(room.retryTimer);
      room.retryTimer = undefined;
    }
    room.subController?.abort();
    room.subController = null;
    room.subReady = null;
    rooms.delete(citadelId);
  }

  function closeLocalPerson(citadelId: string, room: RedisRoom, key: string): void {
    const entries = room.people.get(key);
    if (!entries) return;
    room.people.delete(key);
    for (const entry of [...entries]) {
      entry.removed = true;
      safeClose(entry.listener);
    }
    if (roomListenerCount(room) === 0) teardownRoom(citadelId, room);
  }

  async function placesOf(citadelId: string): Promise<Map<string, Place>> {
    try {
      const raw = await redisCommand(config, ["HGETALL", presenceKeyOf(citadelId)]);
      return parsePresenceEntries(raw, Date.now());
    } catch {
      return new Map();
    }
  }

  async function handlePubSubPayload(citadelId: string, room: RedisRoom, payload: string): Promise<void> {
    if (rooms.get(citadelId) !== room) return;
    const msg = parseHubMessage(payload);
    if (!msg || msg.origin === instanceId) return;
    if (!markSeen(room, msg.id)) return;

    if (msg.kind === "event") {
      sendEventLocal(room, msg.event);
      return;
    }
    if (msg.kind === "remove") {
      closeLocalPerson(citadelId, room, msg.key);
      return;
    }
    const places = await placesOf(citadelId);
    if (rooms.get(citadelId) !== room) return;
    for (const [myKey, entries] of room.people.entries()) {
      const view = buildPageView(msg.rev, msg.bookId, msg.people, myKey, places);
      if (!view) continue;
      const event: LiveEvent = { type: "page", view };
      for (const entry of [...entries]) safeSend(entry.listener, event);
    }
  }

  function startSubscribeLoop(citadelId: string, room: RedisRoom, attempt: number): Promise<void> {
    const gen = ++room.subGen;
    const controller = new AbortController();
    room.subController = controller;

    let resolveReady: () => void = () => {};
    const ready = new Promise<void>((resolve) => {
      resolveReady = resolve;
    });

    const scheduleRetry = () => {
      if (gen !== room.subGen || rooms.get(citadelId) !== room || roomListenerCount(room) === 0) return;
      const delay = Math.min(SUB_MAX_BACKOFF_MS, SUB_BASE_BACKOFF_MS * 2 ** attempt);
      room.retryTimer = setTimeout(() => {
        room.retryTimer = undefined;
        if (gen !== room.subGen || rooms.get(citadelId) !== room || roomListenerCount(room) === 0) return;
        room.subReady = startSubscribeLoop(citadelId, room, attempt + 1);
      }, delay);
    };

    void (async () => {
      let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
      try {
        const stream = await redisSubscribe(config, channelOf(citadelId), controller.signal);
        resolveReady();
        if (gen !== room.subGen || rooms.get(citadelId) !== room) {
          stream.cancel().catch(() => {});
          return;
        }
        reader = stream.getReader();
        const parser = createPubSubParser();
        while (gen === room.subGen && rooms.get(citadelId) === room) {
          const { value, done } = await reader.read();
          if (gen !== room.subGen || rooms.get(citadelId) !== room) break;
          if (done) {
            for (const payload of parser.end()) void handlePubSubPayload(citadelId, room, payload);
            break;
          }
          if (value) {
            for (const payload of parser.push(value)) void handlePubSubPayload(citadelId, room, payload);
          }
        }
      } catch {
        resolveReady();
      } finally {
        reader?.cancel().catch(() => {});
        if (gen === room.subGen && rooms.get(citadelId) === room && roomListenerCount(room) > 0) {
          scheduleRetry();
        }
      }
    })();

    return ready;
  }

  function ensureRoom(citadelId: string): RedisRoom {
    let room = rooms.get(citadelId);
    if (!room) {
      room = {
        people: new Map(),
        seenSet: new Set(),
        seenOrder: [],
        subGen: 0,
        subController: null,
        subReady: null,
        retryTimer: undefined,
      };
      rooms.set(citadelId, room);
    }
    if (!room.subReady) {
      room.subReady = startSubscribeLoop(citadelId, room, 0);
    }
    return room;
  }

  const hub: TogetherHub = {
    placesOf,

    async prepare(citadelId, key, listener) {
      const room = ensureRoom(citadelId);
      const connId = newId();
      const field = `${key}:${connId}`;
      const prefix = `${key}:`;
      const entry: LocalConnEntry = { connId, listener, removed: false };
      let entries = room.people.get(key);
      if (!entries) {
        entries = new Set();
        room.people.set(key, entries);
      }
      entries.add(entry);

      let active = false;
      let activating = false;
      let disconnected = false;
      const runDisconnect = async () => {
        const leaveId = newId();
        const leaveMsg: HubMessage = {
          id: leaveId,
          origin: instanceId,
          kind: "event",
          event: { type: "place", key, place: null },
        };
        try {
          const res = await redisCommand(config, [
            "EVAL",
            PRESENCE_DISCONNECT_SCRIPT,
            1,
            presenceKeyOf(citadelId),
            field,
            prefix,
            Date.now() - PRESENCE_TTL_MS,
            channelOf(citadelId),
            JSON.stringify(leaveMsg),
          ]);
          const current = rooms.get(citadelId);
          if (Number(res) === 1 && current && markSeen(current, leaveId)) {
            sendEventLocal(current, { type: "place", key, place: null });
          }
        } catch {
          // Presence expires after 40 s if Redis was unreachable on disconnect.
        }
      };

      const prepared: PreparedStream = {
        async activate() {
          if (disconnected || entry.removed) return false;
          if (active) return true;
          if (activating) return false;
          const current = rooms.get(citadelId);
          const group = current?.people.get(key);
          if (!current || current !== room || !group?.has(entry)) {
            return false;
          }
          activating = true;

          const now = Date.now();
          const arriveId = newId();
          const arriveMsg: HubMessage = {
            id: arriveId,
            origin: instanceId,
            kind: "event",
            event: { type: "place", key, place: EMPTY_PLACE },
          };
          try {
            const res = await redisCommand(config, [
              "EVAL",
              PRESENCE_CONNECT_SCRIPT,
              1,
              presenceKeyOf(citadelId),
              field,
              prefix,
              now,
              now - PRESENCE_TTL_MS,
              EMPTY_PLACE_JSON,
              PRESENCE_HASH_TTL_SEC,
              channelOf(citadelId),
              JSON.stringify(arriveMsg),
            ]);
            if (disconnected || entry.removed) {
              await runDisconnect();
              return false;
            }
            active = true;
            const arrived = Array.isArray(res) && Number(res[0]) === 1;
            if (arrived && rooms.get(citadelId) === room && markSeen(room, arriveId)) {
              sendEventLocal(room, { type: "place", key, place: EMPTY_PLACE });
            }
            return true;
          } catch {
            // Keep the stream alive; the next keep-alive or reconnect will update presence.
            if (disconnected || entry.removed) return false;
            active = true;
            return true;
          } finally {
            activating = false;
          }
        },

        async refresh() {
          if (disconnected || !active || entry.removed) return;
          const now = Date.now();
          const msgPrefix = newId();
          try {
            const res = await redisCommand(config, [
              "EVAL",
              PRESENCE_REFRESH_SCRIPT,
              1,
              presenceKeyOf(citadelId),
              field,
              now,
              now - PRESENCE_TTL_MS,
              PRESENCE_HASH_TTL_SEC,
              channelOf(citadelId),
              instanceId,
              msgPrefix,
            ]);
            const current = rooms.get(citadelId);
            if (!current || !Array.isArray(res)) return;
            for (const goneKey of res) {
              if (typeof goneKey !== "string") continue;
              const msgId = `${msgPrefix}-${goneKey}`;
              if (markSeen(current, msgId)) {
                sendEventLocal(current, { type: "place", key: goneKey, place: null });
              }
            }
          } catch {
            // Next 15 s tick retries before the 40 s presence window expires.
          }
        },

        async disconnect() {
          if (disconnected) return;
          disconnected = true;
          const wasActive = active;
          active = false;
          const current = rooms.get(citadelId);
          const group = current?.people.get(key);
          if (current && group) {
            group.delete(entry);
            if (group.size === 0) current.people.delete(key);
            if (roomListenerCount(current) === 0) teardownRoom(citadelId, current);
          }
          if (wasActive && !entry.removed) await runDisconnect();
        },
      };

      // Wait until pub/sub is subscribed before returning so no mark or leave is missed during readMember.
      await room.subReady;
      return prepared;
    },

    async connect(citadelId, key, listener) {
      const prepared = await hub.prepare(citadelId, key, listener);
      await prepared.activate();
      return prepared;
    },

    async move(citadelId, key, place) {
      const msgId = newId();
      const event: LiveEvent = { type: "place", key, place };
      const msg: HubMessage = { id: msgId, origin: instanceId, kind: "event", event };
      try {
        const res = await redisCommand(config, [
          "EVAL",
          PRESENCE_MOVE_SCRIPT,
          1,
          presenceKeyOf(citadelId),
          `${key}:`,
          Date.now() - PRESENCE_TTL_MS,
          JSON.stringify(place),
          channelOf(citadelId),
          JSON.stringify(msg),
        ]);
        if (Number(res) !== 1) return false;
        const room = rooms.get(citadelId);
        if (room && markSeen(room, msgId)) sendEventLocal(room, event);
        return true;
      } catch {
        return false;
      }
    },

    async broadcastMarks(citadelId, key, rev, change) {
      const msgId = newId();
      const event: LiveEvent = { type: "marks", key, rev, change };
      const msg: HubMessage = { id: msgId, origin: instanceId, kind: "event", event };
      const room = rooms.get(citadelId);
      if (room && markSeen(room, msgId)) sendEventLocal(room, event);
      try {
        await redisCommand(config, ["PUBLISH", channelOf(citadelId), JSON.stringify(msg)]);
      } catch {
        // Clients recover missed events on the next rev gap or stream reconnect.
      }
    },

    async broadcastPage(citadel) {
      const msgId = newId();
      const people: PagePerson[] = citadel.people.map((p) => ({
        key: personKey(citadel.id, p.hash),
        name: p.name,
        tint: p.tint,
        highlights: p.marks?.highlights ?? [],
        notes: p.marks?.notes ?? [],
      }));
      const rev = citadel.rev ?? 0;
      const msg: HubMessage = { id: msgId, origin: instanceId, kind: "page", rev, bookId: citadel.bookId, people };

      const room = rooms.get(citadel.id);
      if (room && markSeen(room, msgId)) {
        const places = await placesOf(citadel.id);
        for (const [myKey, entries] of room.people.entries()) {
          const view = buildPageView(rev, citadel.bookId, people, myKey, places);
          if (!view) continue;
          const event: LiveEvent = { type: "page", view };
          for (const entry of [...entries]) safeSend(entry.listener, event);
        }
      }
      try {
        await redisCommand(config, ["PUBLISH", channelOf(citadel.id), JSON.stringify(msg)]);
      } catch {
        // Clients recover on the next rev gap or stream reconnect.
      }
    },

    async removePerson(citadelId, key) {
      const msgId = newId();
      const msg: HubMessage = { id: msgId, origin: instanceId, kind: "remove", key };
      const room = rooms.get(citadelId);
      if (room && markSeen(room, msgId)) closeLocalPerson(citadelId, room, key);
      try {
        await redisCommand(config, [
          "EVAL",
          PRESENCE_REMOVE_SCRIPT,
          1,
          presenceKeyOf(citadelId),
          `${key}:`,
          channelOf(citadelId),
          JSON.stringify(msg),
        ]);
      } catch {
        // Presence expires after 40 s if Redis was unreachable.
      }
    },
  };
  return hub;
}

// On globalThis so dev reloads and separately bundled routes share one live hub.
const shared = globalThis as typeof globalThis & {
  limnLocalHub?: TogetherHub;
  limnRedisHub?: { url: string; token: string; hub: TogetherHub };
};

export function togetherHub(): TogetherHub {
  const config = redisConfig();
  if (!config) {
    assertSharingAvailable();
    return (shared.limnLocalHub ??= createLocalHub());
  }
  if (
    shared.limnRedisHub &&
    shared.limnRedisHub.url === config.url &&
    shared.limnRedisHub.token === config.token
  ) {
    return shared.limnRedisHub.hub;
  }
  const hub = createRedisHub(config);
  shared.limnRedisHub = { url: config.url, token: config.token, hub };
  return hub;
}
