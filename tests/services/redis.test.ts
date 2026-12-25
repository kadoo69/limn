import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as make } from "@/app/api/citadel/route";
import { GET as look, POST as join } from "@/app/api/citadel/[id]/join/route";
import { GET as live } from "@/app/api/citadel/[id]/live/route";
import { GET as getMarks, PUT as putMarks } from "@/app/api/citadel/[id]/marks/route";
import { PUT as putPlace } from "@/app/api/citadel/[id]/place/route";
import { POST as translatePost } from "@/app/api/translate/route";
import { SECRET_HEADER } from "@/lib/citadel/types";
import { explain, Refused } from "@/lib/client/citadelCalls";
import { redisStore } from "@/lib/server/citadel/redis";
import { SHARING_UNAVAILABLE_MESSAGE, type StoredCitadel, type StoredPerson } from "@/lib/server/citadel/store";
import { getClientIp } from "@/lib/server/http";
import { assertRateLimit, resetRateLimits } from "@/lib/server/rateLimit";
import { redisConfig } from "@/lib/server/redis";
import { createRedisHub, personKey } from "@/lib/server/together/hub";
import type { LiveEvent, MarksChange, Place } from "@/lib/together/types";
import type { BookGraph } from "@/lib/types";

const REDIS_URL = "https://fake-upstash.test";
const REDIS_TOKEN = "upstash-secret-token-9f8e7d";
const BOOK = "william-james-habit";
const [ASHA, RAVI] = ["a".repeat(64), "b".repeat(64)];
const encoder = new TextEncoder();

function makePerson(name: string, hash: string, tint: number): StoredPerson {
  return { hash, name, tint, rooms: {}, lamps: {} };
}

function makeCitadel(n: number, made = Date.now(), people: StoredPerson[] = []): StoredCitadel {
  return { id: n.toString(16).padStart(32, "0"), bookId: BOOK, made, people };
}

/** Small in-memory fake of the Upstash Redis REST API (single command, /pipeline, and /subscribe SSE). */
class FakeUpstash {
  readonly strings = new Map<string, string>();
  readonly hashes = new Map<string, Map<string, string>>();
  readonly zsets = new Map<string, Map<string, number>>();
  readonly expiresAt = new Map<string, number>();
  readonly subscribers = new Map<string, Set<ReadableStreamDefaultController<Uint8Array>>>();
  readonly commands: (string | number)[][] = [];
  readonly seenUrls: string[] = [];
  silent = false;
  alwaysConflict = false;
  failStatus: number | null = null;
  beforeCommand?: (cmd: (string | number)[]) => Promise<void> | void;

  private purgeIfExpired(key: string): void {
    const exp = this.expiresAt.get(key);
    if (exp !== undefined && Date.now() >= exp) {
      this.expiresAt.delete(key);
      this.strings.delete(key);
      this.hashes.delete(key);
      this.zsets.delete(key);
    }
  }

  private getHash(key: string, create = false): Map<string, string> | null {
    this.purgeIfExpired(key);
    let map = this.hashes.get(key) ?? null;
    if (!map && create) {
      map = new Map();
      this.hashes.set(key, map);
    }
    return map;
  }

  private getZset(key: string, create = false): Map<string, number> | null {
    this.purgeIfExpired(key);
    let map = this.zsets.get(key) ?? null;
    if (!map && create) {
      map = new Map();
      this.zsets.set(key, map);
    }
    return map;
  }

  private setExpire(key: string, sec: number): number {
    this.purgeIfExpired(key);
    if (!this.strings.has(key) && !this.hashes.has(key) && !this.zsets.has(key)) return 0;
    this.expiresAt.set(key, Date.now() + sec * 1000);
    return 1;
  }

  private publish(channel: string, payload: string): number {
    const subs = this.subscribers.get(channel);
    if (!subs) return 0;
    const frame = encoder.encode(`data: message,${channel},${payload}\n\n`);
    let count = 0;
    for (const ctrl of [...subs]) {
      try {
        ctrl.enqueue(frame);
        count += 1;
      } catch {
        subs.delete(ctrl);
      }
    }
    return count;
  }

  private runEval(script: string, numKeys: number, rest: (string | number)[]): unknown {
    const keys = rest.slice(0, numKeys).map(String);
    const args = rest.slice(numKeys).map(String);
    const tag = script.split("\n")[0]?.trim() ?? "";

    if (tag === "-- add-citadel") {
      const [indexKey, itemKey, bookKey] = keys;
      const [id, data, maxStr, nowStr, ttlStr, scoreStr, book] = args;
      if (!indexKey || !itemKey || !id || !data) return 0;
      const zset = this.getZset(indexKey, true)!;
      const max = Number(maxStr);
      const now = Number(nowStr);
      if (zset.size >= max) {
        for (const [member, score] of [...zset.entries()]) {
          if (score <= now) zset.delete(member);
        }
      }
      if (zset.size >= max) return 0;
      const hash = this.getHash(itemKey, true)!;
      hash.set("v", "1");
      hash.set("data", data);
      const ttl = Number(ttlStr);
      if (ttl > 0) this.setExpire(itemKey, ttl);
      else this.expiresAt.delete(itemKey);
      if (book) {
        this.strings.set(bookKey, book);
        this.setExpire(bookKey, ttl);
      }
      zset.set(id, Number(scoreStr));
      return 1;
    }

    if (tag === "-- cas-update") {
      if (this.alwaysConflict) return 0;
      const [indexKey, itemKey, bookKey] = keys;
      const [expectedV, nextV, data, ttlStr, scoreStr, id] = args;
      if (!indexKey || !itemKey || !nextV || !data || !id) return 0;
      const hash = this.getHash(itemKey);
      if (!hash || hash.get("v") !== expectedV) return 0;
      hash.set("v", nextV);
      hash.set("data", data);
      const ttl = Number(ttlStr);
      if (ttl > 0) {
        this.setExpire(itemKey, ttl);
        this.setExpire(bookKey, ttl);
      } else this.expiresAt.delete(itemKey);
      this.getZset(indexKey, true)!.set(id, Number(scoreStr));
      return 1;
    }

    if (tag === "-- cas-delete") {
      const [indexKey, itemKey, bookKey] = keys;
      const [expectedV, id] = args;
      if (!indexKey || !itemKey || !id) return 0;
      const hash = this.getHash(itemKey);
      if (!hash || hash.get("v") !== expectedV) return 0;
      this.hashes.delete(itemKey);
      this.expiresAt.delete(itemKey);
      this.strings.delete(bookKey);
      this.expiresAt.delete(bookKey);
      this.getZset(indexKey)?.delete(id);
      return 1;
    }

    if (tag === "-- pres-connect") {
      const [presKey] = keys;
      const [field, prefix, nowStr, cutoffStr, emptyPlace, ttlStr, channel, arrivePayload] = args;
      if (!presKey || !field || !prefix || !nowStr || !emptyPlace || !channel || !arrivePayload) return [0, "{}"];
      const hash = this.getHash(presKey, true)!;
      const cutoff = Number(cutoffStr);
      let place = emptyPlace;
      let arrived = 1;
      for (const [f, v] of hash.entries()) {
        if (!f.startsWith(prefix)) continue;
        const sep = v.indexOf(":");
        const ts = sep > 0 ? Number(v.slice(0, sep)) : 0;
        if (ts >= cutoff) {
          arrived = 0;
          place = v.slice(sep + 1);
        }
      }
      hash.set(field, `${nowStr}:${place}`);
      this.setExpire(presKey, Number(ttlStr));
      if (arrived === 1) this.publish(channel, arrivePayload);
      return [arrived, place];
    }

    if (tag === "-- pres-refresh") {
      const [presKey] = keys;
      const [field, nowStr, cutoffStr, ttlStr, channel, origin, msgPrefix] = args;
      if (!presKey || !field || !nowStr || !channel || !origin || !msgPrefix) return [];
      const hash = this.getHash(presKey, true)!;
      const cur = hash.get(field);
      if (cur !== undefined) {
        const sep = cur.indexOf(":");
        const place = sep > 0 ? cur.slice(sep + 1) : '{"part":null,"at":null,"writing":null}';
        hash.set(field, `${nowStr}:${place}`);
        this.setExpire(presKey, Number(ttlStr));
      }
      const cutoff = Number(cutoffStr);
      const alive = new Set<string>();
      const staleFields: string[] = [];
      const staleKeys = new Set<string>();
      for (const [f, v] of hash.entries()) {
        const ksep = f.indexOf(":");
        const pkey = ksep > 0 ? f.slice(0, ksep) : "";
        const vsep = v.indexOf(":");
        const ts = vsep > 0 ? Number(v.slice(0, vsep)) : 0;
        if (ts >= cutoff) alive.add(pkey);
        else {
          staleFields.push(f);
          staleKeys.add(pkey);
        }
      }
      for (const f of staleFields) hash.delete(f);
      const gone: string[] = [];
      for (const pkey of staleKeys) {
        if (/^[0-9a-f]+$/.test(pkey) && !alive.has(pkey)) {
          gone.push(pkey);
          const payload = JSON.stringify({
            id: `${msgPrefix}-${pkey}`,
            origin,
            kind: "event",
            event: { type: "place", key: pkey, place: null },
          });
          this.publish(channel, payload);
        }
      }
      return gone;
    }

    if (tag === "-- pres-disconnect") {
      const [presKey] = keys;
      const [field, prefix, cutoffStr, channel, leavePayload] = args;
      if (!presKey || !field || !prefix || !channel || !leavePayload) return 0;
      const hash = this.getHash(presKey);
      if (!hash || !hash.delete(field)) return 0;
      const cutoff = Number(cutoffStr);
      for (const [f, v] of hash.entries()) {
        if (!f.startsWith(prefix)) continue;
        const sep = v.indexOf(":");
        const ts = sep > 0 ? Number(v.slice(0, sep)) : 0;
        if (ts >= cutoff) return 0;
      }
      this.publish(channel, leavePayload);
      return 1;
    }

    if (tag === "-- pres-move") {
      const [presKey] = keys;
      const [prefix, cutoffStr, placeJson, channel, movePayload] = args;
      if (!presKey || !prefix || !placeJson || !channel || !movePayload) return 0;
      const hash = this.getHash(presKey);
      if (!hash) return 0;
      const cutoff = Number(cutoffStr);
      let found = 0;
      for (const [f, v] of [...hash.entries()]) {
        if (!f.startsWith(prefix)) continue;
        const sep = v.indexOf(":");
        const ts = sep > 0 ? Number(v.slice(0, sep)) : 0;
        if (ts >= cutoff) {
          found = 1;
          hash.set(f, `${ts}:${placeJson}`);
        }
      }
      if (found === 1) this.publish(channel, movePayload);
      return found;
    }

    if (tag === "-- pres-remove") {
      const [presKey] = keys;
      const [prefix, channel, removePayload] = args;
      if (!presKey || !prefix || !channel || !removePayload) return 0;
      const hash = this.getHash(presKey);
      if (hash) {
        for (const f of [...hash.keys()]) {
          if (f.startsWith(prefix)) hash.delete(f);
        }
      }
      this.publish(channel, removePayload);
      return 1;
    }

    throw new Error(`Unsupported EVAL script: ${tag}`);
  }

  private exec(cmd: (string | number)[]): unknown {
    this.commands.push(cmd);
    const op = String(cmd[0] ?? "").toUpperCase();
    if (op === "HGET") {
      const hash = this.getHash(String(cmd[1]));
      return hash?.get(String(cmd[2])) ?? null;
    }
    if (op === "GET") {
      this.purgeIfExpired(String(cmd[1]));
      return this.strings.get(String(cmd[1])) ?? null;
    }
    if (op === "HMGET") {
      const hash = this.getHash(String(cmd[1]));
      return cmd.slice(2).map((field) => hash?.get(String(field)) ?? null);
    }
    if (op === "HGETALL") {
      const hash = this.getHash(String(cmd[1]));
      if (!hash) return [];
      const out: string[] = [];
      for (const [f, v] of hash.entries()) out.push(f, v);
      return out;
    }
    if (op === "INCR") {
      const key = String(cmd[1]);
      this.purgeIfExpired(key);
      const next = Number(this.strings.get(key) ?? "0") + 1;
      this.strings.set(key, String(next));
      return next;
    }
    if (op === "EXPIRE") {
      return this.setExpire(String(cmd[1]), Number(cmd[2]));
    }
    if (op === "PUBLISH") {
      return this.publish(String(cmd[1]), String(cmd[2]));
    }
    if (op === "EVAL") {
      return this.runEval(String(cmd[1]), Number(cmd[2]), cmd.slice(3));
    }
    throw new Error(`Unsupported fake Redis command: ${op}`);
  }

  readonly fetch: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input.toString();
    this.seenUrls.push(url);

    const headers = new Headers(init?.headers);
    if (headers.get("authorization") !== `Bearer ${REDIS_TOKEN}`) {
      return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
    }

    if (this.silent) {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
      });
    }

    if (this.failStatus !== null) {
      // Deliberately echo the token in the upstream body to verify our code never surfaces it.
      return new Response(`upstream failed for ${REDIS_TOKEN}`, { status: this.failStatus });
    }

    if (url.startsWith(`${REDIS_URL}/subscribe/`)) {
      const channel = decodeURIComponent(url.slice(`${REDIS_URL}/subscribe/`.length));
      let ctrlRef: ReadableStreamDefaultController<Uint8Array> | null = null;
      const body = new ReadableStream<Uint8Array>({
        start: (controller) => {
          ctrlRef = controller;
          let set = this.subscribers.get(channel);
          if (!set) {
            set = new Set();
            this.subscribers.set(channel, set);
          }
          set.add(controller);
          controller.enqueue(encoder.encode(`data: subscribe,${channel},${set.size}\n\n`));
          init?.signal?.addEventListener(
            "abort",
            () => {
              set?.delete(controller);
              try {
                controller.close();
              } catch {
                // Already closed.
              }
            },
            { once: true },
          );
        },
        cancel: () => {
          if (ctrlRef) this.subscribers.get(channel)?.delete(ctrlRef);
        },
      });
      return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    }

    if (url === `${REDIS_URL}/pipeline`) {
      const batch = JSON.parse(String(init?.body ?? "[]")) as (string | number)[][];
      const results: { result: unknown }[] = [];
      for (const cmd of batch) {
        await this.beforeCommand?.(cmd);
        results.push({ result: this.exec(cmd) });
      }
      return new Response(JSON.stringify(results), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    if (url === REDIS_URL) {
      const cmd = JSON.parse(String(init?.body ?? "[]")) as (string | number)[];
      await this.beforeCommand?.(cmd);
      return new Response(JSON.stringify({ result: this.exec(cmd) }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response("not found", { status: 404 });
  };
}

let dir: string;
const cleanups: (() => void | Promise<void>)[] = [];

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "redis-test-"));
  vi.stubEnv("LIMN_CITADEL_DIR", dir);
  resetRateLimits();
});

afterEach(async () => {
  vi.useRealTimers();
  while (cleanups.length > 0) {
    const fn = cleanups.pop();
    try {
      await fn?.();
    } catch {
      // Already cleaned up.
    }
  }
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rmSync(dir, { recursive: true, force: true });
});

describe("Upstash Redis backend", () => {
  it("handles two writers at once with CAS retries, returns 503 on persistent conflict, and enforces max palaces with EXPIRE", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const t0 = 1_700_000_000_000;
    vi.setSystemTime(t0);

    const fake = new FakeUpstash();
    vi.stubGlobal("fetch", fake.fetch);
    const store = redisStore({ url: REDIS_URL, token: REDIS_TOKEN }, { max: 2, maxAttempts: 4, retryDelayMs: 0 });

    const c1 = makeCitadel(1, t0);
    expect(await store.add(c1)).toBe(true);
    expect(fake.expiresAt.get(`limn:{citadel}:${c1.id}`)).toBe(t0 + 3_600_000);

    // Hold the first CAS write until both writers have read version 1 so a real conflict occurs.
    let hmgets = 0;
    let releaseBothRead: () => void = () => {};
    const bothRead = new Promise<void>((resolve) => {
      releaseBothRead = resolve;
    });
    fake.beforeCommand = async (cmd) => {
      if (cmd[0] === "HMGET") {
        hmgets += 1;
        if (hmgets === 2) releaseBothRead();
      } else if (cmd[0] === "EVAL" && String(cmd[1]).startsWith("-- cas-update") && hmgets < 2) {
        await bothRead;
      }
    };

    await Promise.all([
      store.change(c1.id, (c) => ({ keep: { ...c, people: [...c.people, makePerson("Asha", ASHA, 0)] }, give: "asha" })),
      store.change(c1.id, (c) => ({ keep: { ...c, people: [...c.people, makePerson("Ravi", RAVI, 1)] }, give: "ravi" })),
    ]);

    fake.beforeCommand = undefined;
    const merged = await store.read(c1.id);
    expect(merged?.people.map((p) => p.name).sort()).toEqual(["Asha", "Ravi"]);
    // Once entered, TTL is cleared via PERSIST.
    expect(fake.expiresAt.has(`limn:{citadel}:${c1.id}`)).toBe(false);
    expect(hmgets).toBeGreaterThanOrEqual(3);

    // Persistent CAS conflicts exhaust retries and return 503.
    fake.alwaysConflict = true;
    await expect(
      store.change(c1.id, (c) => ({ keep: { ...c, rev: (c.rev ?? 0) + 1 }, give: null })),
    ).rejects.toMatchObject({ status: 503, code: "CITADEL_BUSY" });
    fake.alwaysConflict = false;

    // Max palaces (2): never-entered palace expires after 1 hour and frees its slot.
    const emptyPalace = makeCitadel(2, t0);
    expect(await store.add(emptyPalace)).toBe(true);
    expect(await store.add(makeCitadel(3, t0))).toBe(false);

    vi.setSystemTime(t0 + 3_601_000);
    expect(await store.read(emptyPalace.id)).toBeNull();
    expect(await store.read(c1.id)).not.toBeNull();
    expect(await store.add(makeCitadel(3, Date.now()))).toBe(true);
    expect(await store.add(makeCitadel(4, Date.now()))).toBe(false);
  });

  it("keeps a shared own book beside its palace, for 30 days after the last use, and removes both together", async () => {
    const fake = new FakeUpstash();
    vi.stubGlobal("fetch", fake.fetch);
    const store = redisStore({ url: REDIS_URL, token: REDIS_TOKEN });
    const palace = { ...makeCitadel(77), bookId: "shared-77" };
    const book = { bookId: "shared-77", title: "Mine" } as unknown as BookGraph;
    const bookKey = `limn:{citadel}:${palace.id}:book`;
    const daysLeft = () => ((fake.expiresAt.get(bookKey) ?? 0) - Date.now()) / 86_400_000;

    expect(await store.add(palace, book)).toBe(true);
    expect(await store.readBook(palace.id)).toEqual(book);
    expect(daysLeft()).toBeLessThan(0.05);

    await store.change(palace.id, (c) => ({ keep: { ...c, people: [makePerson("A", "a".repeat(64), 0)] }, give: null }));
    expect(daysLeft()).toBeGreaterThan(29.9);
    expect(daysLeft()).toBeLessThanOrEqual(30);

    await store.change(palace.id, () => ({ keep: null, give: null }));
    expect(await store.readBook(palace.id)).toBeNull();
    expect(await store.read(palace.id)).toBeNull();
  });

  it("delivers pub/sub events across two processes without duplicates and keeps the token out of URLs and errors", async () => {
    const fake = new FakeUpstash();
    vi.stubGlobal("fetch", fake.fetch);
    const config = { url: REDIS_URL, token: REDIS_TOKEN };
    const hubA = createRedisHub(config);
    const hubB = createRedisHub(config);

    const id = "3".repeat(32);
    const ashaKey = personKey(id, ASHA);
    const raviKey = personKey(id, RAVI);

    const asha1Events: LiveEvent[] = [];
    const asha2Events: LiveEvent[] = [];
    const raviEvents: LiveEvent[] = [];

    const raviConn = await hubB.connect(id, raviKey, { send: (e) => raviEvents.push(e), close: () => {} });
    const asha1Conn = await hubA.connect(id, ashaKey, { send: (e) => asha1Events.push(e), close: () => {} });
    const asha2Conn = await hubB.connect(id, ashaKey, { send: (e) => asha2Events.push(e), close: () => {} });
    cleanups.push(() => raviConn.disconnect(), () => asha1Conn.disconnect(), () => asha2Conn.disconnect());

    await vi.waitFor(() => {
      expect(raviEvents).toEqual([{ type: "place", key: ashaKey, place: { part: null, at: null, writing: null } }]);
    });
    raviEvents.length = 0;
    asha1Events.length = 0;
    asha2Events.length = 0;

    const change: MarksChange = { put: { highlight: { id: "h1", cell: "1-0", start: 0, end: 5, quote: "Hello" } } };
    await hubA.broadcastMarks(id, ashaKey, 2, change);

    await vi.waitFor(() => {
      expect(asha2Events).toHaveLength(1);
      expect(raviEvents).toHaveLength(1);
    });
    await new Promise((done) => setTimeout(done, 20));
    expect(asha1Events).toEqual([{ type: "marks", key: ashaKey, rev: 2, change }]);
    expect(asha2Events).toEqual([{ type: "marks", key: ashaKey, rev: 2, change }]);
    expect(raviEvents).toEqual([{ type: "marks", key: ashaKey, rev: 2, change }]);

    const moved: Place = { part: "t1", at: "1-0/2", writing: null };
    expect(await hubB.move(id, ashaKey, moved)).toBe(true);
    await vi.waitFor(() => expect(raviEvents).toHaveLength(2));
    expect(raviEvents[1]).toEqual({ type: "place", key: ashaKey, place: moved });
    expect(asha1Events).toHaveLength(1);
    expect(asha2Events).toHaveLength(1);

    // Token only ever travels in Authorization header, never in URLs or errors.
    for (const url of fake.seenUrls) expect(url).not.toContain(REDIS_TOKEN);
    fake.failStatus = 500;
    const err = await redisStore(config).read(id).catch((e: unknown) => e);
    fake.failStatus = null;
    expect(err).toMatchObject({ status: 503 });
    expect(String(err)).not.toContain(REDIS_TOKEN);
  });

  it("drops a dead process's presence after 40 s while keep-alive refreshes keep live processes present", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const t0 = 1_700_000_000_000;
    vi.setSystemTime(t0);

    const fake = new FakeUpstash();
    vi.stubGlobal("fetch", fake.fetch);
    const config = { url: REDIS_URL, token: REDIS_TOKEN };
    const hubA = createRedisHub(config);
    const hubB = createRedisHub(config);

    const id = "4".repeat(32);
    const ashaKey = personKey(id, ASHA);
    const raviKey = personKey(id, RAVI);
    const raviEvents: LiveEvent[] = [];

    const raviConn = await hubB.connect(id, raviKey, { send: (e) => raviEvents.push(e), close: () => {} });
    // Process A connects Asha and then dies without calling refresh or disconnect during the test.
    const ashaConn = await hubA.connect(id, ashaKey, { send: () => {}, close: () => {} });
    cleanups.push(() => raviConn.disconnect(), () => ashaConn.disconnect());

    await vi.waitFor(() => expect(raviEvents).toHaveLength(1));
    raviEvents.length = 0;

    // At 15 s and 30 s Ravi refreshes; Asha is still inside the 40 s window.
    vi.setSystemTime(t0 + 15_000);
    await raviConn.refresh();
    vi.setSystemTime(t0 + 30_000);
    await raviConn.refresh();
    const midPlaces = await hubB.placesOf(id);
    expect(midPlaces.has(ashaKey)).toBe(true);
    expect(midPlaces.has(raviKey)).toBe(true);

    // Past 40 s with no refresh from Process A, Asha is gone from placesOf and swept on Ravi's keep-alive.
    vi.setSystemTime(t0 + 45_000);
    const afterPlaces = await hubB.placesOf(id);
    expect(afterPlaces.has(ashaKey)).toBe(false);
    expect(afterPlaces.has(raviKey)).toBe(true);

    await raviConn.refresh();
    expect(raviEvents).toEqual([{ type: "place", key: ashaKey, place: null }]);
  });

  it("uses Redis INCR/EXPIRE only for shared buckets and falls back to memory after 800 ms when Redis is silent", async () => {
    const fake = new FakeUpstash();
    vi.stubEnv("UPSTASH_REDIS_REST_URL", REDIS_URL);
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", REDIS_TOKEN);
    vi.stubGlobal("fetch", fake.fetch);

    const reqFrom = (ip: string) =>
      new Request("http://localhost/api/citadel", { method: "POST", headers: { "x-forwarded-for": ip } });

    // Non-shared bucket stays in memory with zero Redis commands.
    await assertRateLimit(reqFrom("10.0.0.1"), "togetherPlace");
    expect(fake.commands).toHaveLength(0);

    // Shared bucket (citadelMake, limit 10) uses Redis INCR + EXPIRE and blocks the 11th call.
    for (let i = 0; i < 10; i += 1) {
      await assertRateLimit(reqFrom("10.0.0.1"), "citadelMake");
    }
    expect(fake.commands.some((c) => c[0] === "INCR")).toBe(true);
    expect(fake.commands.some((c) => c[0] === "EXPIRE")).toBe(true);
    await expect(assertRateLimit(reqFrom("10.0.0.1"), "citadelMake")).rejects.toMatchObject({
      status: 429,
      code: "RATE_LIMITED",
    });

    // When Redis is silent, each call times out at 800 ms and falls back to memory without opening the gate.
    resetRateLimits();
    fake.silent = true;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });

    for (let i = 0; i < 10; i += 1) {
      const pending = assertRateLimit(reqFrom("10.0.0.2"), "citadelMake");
      await vi.advanceTimersByTimeAsync(800);
      await pending;
    }
    const blocked = assertRateLimit(reqFrom("10.0.0.2"), "citadelMake").catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(800);
    const err = await blocked;
    expect(err).toMatchObject({ status: 429, code: "RATE_LIMITED" });
    expect(String(err)).not.toContain(REDIS_TOKEN);
  });

  it("stays on local files and memory with zero fetch calls when Redis env vars are not both set", async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    const mockFetch = vi.fn<typeof fetch>(() => {
      throw new Error("Unexpected network call");
    });
    vi.stubGlobal("fetch", mockFetch);

    // Only one variable set must still stay local.
    vi.stubEnv("UPSTASH_REDIS_REST_URL", REDIS_URL);

    const made = await make(
      new Request("http://localhost/api/citadel", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ bookId: BOOK }),
      }),
    );
    expect(made.status).toBe(201);
    const { id } = (await made.json()) as { id: string };

    const joined = await join(
      new Request(`http://localhost/api/citadel/${id}/join`, {
        method: "POST",
        headers: { "content-type": "application/json", [SECRET_HEADER]: ASHA },
        body: JSON.stringify({ bookId: BOOK, name: "Asha", rooms: {}, lamps: {} }),
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(joined.status).toBe(200);

    const put = await putMarks(
      new Request(`http://localhost/api/citadel/${id}/marks`, {
        method: "PUT",
        headers: { "content-type": "application/json", [SECRET_HEADER]: ASHA },
        body: JSON.stringify({ put: { highlight: { id: "h1", cell: "1-0", start: 0, end: 4, quote: "Word" } } }),
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(put.status).toBe(200);

    const moved = await putPlace(
      new Request(`http://localhost/api/citadel/${id}/place`, {
        method: "PUT",
        headers: { "content-type": "application/json", [SECRET_HEADER]: ASHA },
        body: JSON.stringify({ part: "t1", at: "1-0/0", writing: null }),
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(moved.status).toBe(200);

    const page = await getMarks(
      new Request(`http://localhost/api/citadel/${id}/marks`, {
        method: "GET",
        headers: { [SECRET_HEADER]: ASHA },
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(page.status).toBe(200);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("supports prepare and activate on the Redis hub without missing marks or leaving ghost presence", async () => {
    const fake = new FakeUpstash();
    vi.stubGlobal("fetch", fake.fetch);
    const config = { url: REDIS_URL, token: REDIS_TOKEN };
    const hubA = createRedisHub(config);
    const hubB = createRedisHub(config);

    const id = "5".repeat(32);
    const ashaKey = personKey(id, ASHA);
    const raviKey = personKey(id, RAVI);

    // Pending listeners get marks from peer processes before activate() without showing presence.
    const pendingEvents: LiveEvent[] = [];
    let pendingClosed = false;
    const pending = await hubA.prepare(id, ashaKey, {
      send: (e) => pendingEvents.push(e),
      close: () => {
        pendingClosed = true;
      },
    });
    cleanups.push(() => pending.disconnect());

    expect((await hubB.placesOf(id)).has(ashaKey)).toBe(false);
    expect(await hubB.move(id, ashaKey, { part: "p1", at: "1-0/0", writing: null })).toBe(false);

    const midChange: MarksChange = { put: { highlight: { id: "h-mid", cell: "1-0", start: 0, end: 4, quote: "Word" } } };
    await hubB.broadcastMarks(id, raviKey, 2, midChange);
    await vi.waitFor(() => {
      expect(pendingEvents).toEqual([{ type: "marks", key: raviKey, rev: 2, change: midChange }]);
    });

    expect(await pending.activate()).toBe(true);
    expect(pendingClosed).toBe(false);
    expect((await hubB.placesOf(id)).has(ashaKey)).toBe(true);
    await pending.disconnect();

    // If another process removes the reader before activate(), activate() returns false with no ghost presence.
    let kicked = false;
    const doomed = await hubA.prepare(id, ashaKey, {
      send: () => {},
      close: () => {
        kicked = true;
      },
    });
    cleanups.push(() => doomed.disconnect());

    await hubB.removePerson(id, ashaKey);
    await vi.waitFor(() => expect(kicked).toBe(true));
    expect(await doomed.activate()).toBe(false);
    expect((await hubB.placesOf(id)).has(ashaKey)).toBe(false);
    expect(await hubB.move(id, ashaKey, { part: "p1", at: "1-0/1", writing: null })).toBe(false);
  });

  it("answers with one plain sentence for sharing on Vercel without Redis while other routes still work", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    vi.stubEnv("KV_REST_API_URL", "");
    vi.stubEnv("KV_REST_API_TOKEN", "");

    const id = "6".repeat(32);
    const makeRes = await make(
      new Request("http://localhost/api/citadel", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ bookId: BOOK }),
      }),
    );
    expect(makeRes.status).toBe(503);
    expect(await makeRes.json()).toEqual({
      error: { code: "SHARING_UNAVAILABLE", message: SHARING_UNAVAILABLE_MESSAGE },
    });

    const lookRes = await look(new Request(`http://localhost/api/citadel/${id}/join`), {
      params: Promise.resolve({ id }),
    });
    expect(lookRes.status).toBe(503);
    expect(await lookRes.json()).toEqual({
      error: { code: "SHARING_UNAVAILABLE", message: SHARING_UNAVAILABLE_MESSAGE },
    });

    const liveRes = await live(
      new Request(`http://localhost/api/citadel/${id}/live`, { headers: { [SECRET_HEADER]: ASHA } }),
      { params: Promise.resolve({ id }) },
    );
    expect(liveRes.status).toBe(503);
    expect(await liveRes.json()).toEqual({
      error: { code: "SHARING_UNAVAILABLE", message: SHARING_UNAVAILABLE_MESSAGE },
    });

    expect(explain(new Refused(503, SHARING_UNAVAILABLE_MESSAGE, "SHARING_UNAVAILABLE"))).toBe(
      SHARING_UNAVAILABLE_MESSAGE,
    );

    const other = await translatePost(
      new Request("http://localhost/api/translate", {
        method: "POST",
        headers: { "content-type": "application/json", "x-vercel-forwarded-for": "203.0.113.10" },
        body: JSON.stringify({ text: "Hello", from: "en-IN", to: "en-IN" }),
      }),
    );
    expect(other.status).toBe(200);
    expect(await other.json()).toEqual({ text: "Hello", trace: [] });
  });

  it("accepts KV_REST_API credentials and uses x-vercel-forwarded-for on Vercel", () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    vi.stubEnv("KV_REST_API_URL", "");
    vi.stubEnv("KV_REST_API_TOKEN", "");
    expect(redisConfig()).toBeNull();

    // Never mix URL and token across the two naming schemes.
    vi.stubEnv("UPSTASH_REDIS_REST_URL", REDIS_URL);
    vi.stubEnv("KV_REST_API_TOKEN", REDIS_TOKEN);
    expect(redisConfig()).toBeNull();

    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("KV_REST_API_URL", `${REDIS_URL}/`);
    expect(redisConfig()).toEqual({ url: REDIS_URL, token: REDIS_TOKEN });

    // Off Vercel, x-forwarded-for is used and x-vercel-forwarded-for is ignored.
    vi.stubEnv("VERCEL", "");
    const localReq = new Request("http://localhost/api/turn", {
      headers: { "x-forwarded-for": "1.1.1.1, 2.2.2.2", "x-vercel-forwarded-for": "9.9.9.9" },
    });
    expect(getClientIp(localReq)).toBe("2.2.2.2");

    // On Vercel, only Vercel's header is trusted; forged x-forwarded-for is ignored.
    vi.stubEnv("VERCEL", "1");
    const vercelReq = new Request("http://localhost/api/turn", {
      headers: { "x-forwarded-for": "1.1.1.1", "x-vercel-forwarded-for": "203.0.113.5" },
    });
    expect(getClientIp(vercelReq)).toBe("203.0.113.5");

    const forgedOnly = new Request("http://localhost/api/turn", {
      headers: { "x-forwarded-for": "1.1.1.1" },
    });
    expect(getClientIp(forgedOnly)).toBe("unknown");
  });
});
