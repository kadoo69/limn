import "server-only";

import { CITADEL_ID } from "@/lib/citadel/types";
import type { BookGraph } from "@/lib/types";
import { HttpError } from "../http";
import { redisCommand, RedisError, type RedisConfig } from "../redis";
import { SHARED_BOOK_TTL_MS } from "./files";
import type { CitadelStore, StoredCitadel } from "./store";

const MAX_CITADELS = 2_000;
const HOUR_MS = 60 * 60 * 1000;
const EMPTY_TTL_SECONDS = 3_600;
const PERMANENT_SCORE = 9_000_000_000_000_000;
const MAX_CAS_ATTEMPTS = 6;
const DEFAULT_RETRY_DELAY_MS = 15;

// Shared hash tag keeps the index and item keys in the same Redis cluster slot for EVAL.
const INDEX_KEY = "limn:{citadel}:index";

const ADD_SCRIPT = `-- add-citadel
if redis.call("ZCARD", KEYS[1]) >= tonumber(ARGV[3]) then
  redis.call("ZREMRANGEBYSCORE", KEYS[1], "-inf", tonumber(ARGV[4]))
end
if redis.call("ZCARD", KEYS[1]) >= tonumber(ARGV[3]) then
  return 0
end
redis.call("HSET", KEYS[2], "v", "1", "data", ARGV[2])
if tonumber(ARGV[5]) > 0 then
  redis.call("EXPIRE", KEYS[2], tonumber(ARGV[5]))
else
  redis.call("PERSIST", KEYS[2])
end
if ARGV[7] ~= "" then
  redis.call("SET", KEYS[3], ARGV[7], "EX", tonumber(ARGV[5]))
end
redis.call("ZADD", KEYS[1], tonumber(ARGV[6]), ARGV[1])
return 1`;

const CAS_UPDATE_SCRIPT = `-- cas-update
if redis.call("HGET", KEYS[2], "v") ~= ARGV[1] then
  return 0
end
redis.call("HSET", KEYS[2], "v", ARGV[2], "data", ARGV[3])
if tonumber(ARGV[4]) > 0 then
  redis.call("EXPIRE", KEYS[2], tonumber(ARGV[4]))
  redis.call("EXPIRE", KEYS[3], tonumber(ARGV[4]))
else
  redis.call("PERSIST", KEYS[2])
end
redis.call("ZADD", KEYS[1], tonumber(ARGV[5]), ARGV[6])
return 1`;

const CAS_DELETE_SCRIPT = `-- cas-delete
if redis.call("HGET", KEYS[2], "v") ~= ARGV[1] then
  return 0
end
redis.call("DEL", KEYS[2], KEYS[3])
redis.call("ZREM", KEYS[1], ARGV[2])
return 1`;

export interface RedisStoreOptions {
  max?: number;
  maxAttempts?: number;
  retryDelayMs?: number;
}

function keyOf(id: string): string {
  if (!CITADEL_ID.test(id)) throw new Error("Not a citadel id.");
  return `limn:{citadel}:${id}`;
}

/** Kept beside the citadel so live ticks never read or write the book text. */
const bookKeyOf = (id: string) => `${keyOf(id)}:book`;

/** Never entered: gone after an hour. A shared brought book: 30 days after it was last used. Anything else stays. */
function lifeOf(citadel: StoredCitadel): { ttlSec: number; score: number } {
  if (citadel.people.length === 0) return { ttlSec: EMPTY_TTL_SECONDS, score: citadel.made + HOUR_MS };
  if (citadel.bookId.startsWith("shared-")) return { ttlSec: SHARED_BOOK_TTL_MS / 1000, score: Date.now() + SHARED_BOOK_TTL_MS };
  return { ttlSec: 0, score: PERMANENT_SCORE };
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runRedis<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    if (err instanceof RedisError) {
      throw new HttpError(503, "STORE_UNAVAILABLE", "The shared palace is temporarily unavailable. Please try again.");
    }
    throw err;
  }
}

export function redisStore(config: RedisConfig, opts: RedisStoreOptions = {}): CitadelStore {
  const max = opts.max ?? MAX_CITADELS;
  const maxAttempts = opts.maxAttempts ?? MAX_CAS_ATTEMPTS;
  const retryDelayMs = opts.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;

  async function read(id: string): Promise<StoredCitadel | null> {
    const raw = await runRedis(() => redisCommand(config, ["HGET", keyOf(id), "data"]));
    if (typeof raw !== "string") return null;
    return JSON.parse(raw) as StoredCitadel;
  }

  async function readBook(id: string): Promise<BookGraph | null> {
    const raw = await runRedis(() => redisCommand(config, ["GET", bookKeyOf(id)]));
    return typeof raw === "string" ? (JSON.parse(raw) as BookGraph) : null;
  }

  async function add(citadel: StoredCitadel, book?: BookGraph): Promise<boolean> {
    const key = keyOf(citadel.id);
    const { ttlSec, score } = lifeOf(citadel);
    const result = await runRedis(() =>
      redisCommand(config, [
        "EVAL",
        ADD_SCRIPT,
        3,
        INDEX_KEY,
        key,
        bookKeyOf(citadel.id),
        citadel.id,
        JSON.stringify(citadel),
        max,
        citadel.made,
        ttlSec,
        score,
        book ? JSON.stringify(book) : "",
      ]),
    );
    return Number(result) === 1;
  }

  const change: CitadelStore["change"] = async (id, work) => {
    const key = keyOf(id);

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      if (attempt > 0 && retryDelayMs > 0) {
        const jitter = Math.floor(Math.random() * retryDelayMs);
        await sleep(retryDelayMs * attempt + jitter);
      }

      const pair = await runRedis(() => redisCommand(config, ["HMGET", key, "v", "data"]));
      if (!Array.isArray(pair)) return null;
      const rawVersion = pair[0];
      const rawData = pair[1];
      if (typeof rawData !== "string") return null;

      const version = typeof rawVersion === "string" ? rawVersion : "0";
      const current = JSON.parse(rawData) as StoredCitadel;
      const { keep, give } = work(current);

      if (keep === null) {
        const ok = await runRedis(() =>
          redisCommand(config, ["EVAL", CAS_DELETE_SCRIPT, 3, INDEX_KEY, key, bookKeyOf(id), version, id]),
        );
        if (Number(ok) === 1) return { give };
        continue;
      }

      const nextVersion = String((Number.parseInt(version, 10) || 0) + 1);
      const { ttlSec, score } = lifeOf(keep);
      const ok = await runRedis(() =>
        redisCommand(config, [
          "EVAL",
          CAS_UPDATE_SCRIPT,
          3,
          INDEX_KEY,
          key,
          bookKeyOf(id),
          version,
          nextVersion,
          JSON.stringify(keep),
          ttlSec,
          score,
          id,
        ]),
      );
      if (Number(ok) === 1) return { give };
    }

    throw new HttpError(503, "CITADEL_BUSY", "Someone else changed this palace at the same time. Please try again.");
  };

  return { add, read, readBook, change };
}
