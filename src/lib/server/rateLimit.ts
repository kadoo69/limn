import "server-only";

import { getClientIp, HttpError } from "./http";
import { redisConfig, redisPipeline, withTimeout, type RedisConfig } from "./redis";

const TEN_SECONDS_MS = 10 * 1000;
const TEN_MINUTES_MS = 10 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
export const MAX_TRACKED_KEYS = 2_000;
const REDIS_LIMIT_TIMEOUT_MS = 800;

export const RATE_LIMITS = {
  turn: { limit: 40, windowMs: TEN_MINUTES_MS },
  ask: { limit: 40, windowMs: TEN_MINUTES_MS },
  follow: { limit: 120, windowMs: TEN_MINUTES_MS },
  act: { limit: 120, windowMs: TEN_MINUTES_MS },
  explain: { limit: 40, windowMs: TEN_MINUTES_MS },
  // A chapter read aloud takes a line every few seconds.
  speak: { limit: 150, windowMs: TEN_MINUTES_MS },
  answer: { limit: 40, windowMs: TEN_MINUTES_MS },
  know: { limit: 12, windowMs: TEN_MINUTES_MS },
  transcribe: { limit: 150, windowMs: TEN_MINUTES_MS },
  translate: { limit: 60, windowMs: TEN_MINUTES_MS },
  note: { limit: 80, windowMs: TEN_MINUTES_MS },
  ingestStart: { limit: 18, windowMs: ONE_HOUR_MS },
  ingestStatus: { limit: 300, windowMs: TEN_MINUTES_MS },
  compile: { limit: 12, windowMs: ONE_HOUR_MS },
  // Once for each chapter that was compiled, and a few more tries.
  furnish: { limit: 16, windowMs: ONE_HOUR_MS },
  // Asked for one part at a time while reading an added chapter, plus the next part ahead.
  words: { limit: 60, windowMs: ONE_HOUR_MS },
  citadelMake: { limit: 10, windowMs: ONE_HOUR_MS },
  citadelJoin: { limit: 30, windowMs: ONE_HOUR_MS },
  // An open citadel looks twice a minute, and four friends may sit behind one address.
  citadelRead: { limit: 200, windowMs: TEN_MINUTES_MS },
  citadelWrite: { limit: 120, windowMs: TEN_MINUTES_MS },
  // Four friends with two tabs each plus reconnects after the 240 s stream rollover.
  togetherLive: { limit: 60, windowMs: TEN_MINUTES_MS },
  togetherMarks: { limit: 300, windowMs: TEN_MINUTES_MS },
  // Two people behind one address, each moving four times a second, fit with a little room to spare.
  togetherPlace: { limit: 100, windowMs: TEN_SECONDS_MS },
} as const;

export type RateLimitBucket = keyof typeof RATE_LIMITS;

interface WindowEntry {
  timestamps: number[];
  windowMs: number;
}

interface RateLimitState {
  buckets: Map<string, WindowEntry>;
  lastPrunedAt: number;
}

// On globalThis so separately bundled routes share one rate-limit table.
const shared = globalThis as typeof globalThis & { limnRateLimit?: RateLimitState };
const state = (shared.limnRateLimit ??= { buckets: new Map<string, WindowEntry>(), lastPrunedAt: 0 });
const buckets = state.buckets;

function pruneExpired(now: number): void {
  for (const [key, entry] of buckets.entries()) {
    const cutoff = now - entry.windowMs;
    const kept = entry.timestamps.filter((t) => t > cutoff);
    if (kept.length === 0) {
      buckets.delete(key);
    } else {
      entry.timestamps = kept;
    }
  }
}

function makeRoom(now: number): void {
  if (Math.abs(now - state.lastPrunedAt) >= TEN_SECONDS_MS) {
    pruneExpired(now);
    state.lastPrunedAt = now;
  }
  if (buckets.size < MAX_TRACKED_KEYS) return;
  // Evict oldest per-IP entries while preserving shared ":everyone" buckets.
  for (const key of buckets.keys()) {
    if (key.endsWith(":everyone")) continue;
    buckets.delete(key);
    if (buckets.size < MAX_TRACKED_KEYS) break;
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  bucket: RateLimitBucket,
  ip: string,
  now = Date.now(),
  times = 1,
): RateLimitResult {
  const { limit, windowMs } = RATE_LIMITS[bucket];
  const rule = { limit: limit * times, windowMs };
  const key = `${bucket}:${ip || "unknown"}`;

  const existing = buckets.get(key);
  if (!existing && buckets.size >= MAX_TRACKED_KEYS) {
    makeRoom(now);
  }

  const cutoff = now - rule.windowMs;
  const timestamps = existing ? existing.timestamps.filter((t) => t > cutoff) : [];

  if (timestamps.length >= rule.limit) {
    const oldest = timestamps[0] ?? now;
    const retryMs = Math.max(1_000, oldest + rule.windowMs - now);
    buckets.delete(key);
    buckets.set(key, { timestamps, windowMs: rule.windowMs });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryMs / 1000),
    };
  }

  timestamps.push(now);
  buckets.delete(key);
  buckets.set(key, { timestamps, windowMs: rule.windowMs });
  return {
    allowed: true,
    remaining: rule.limit - timestamps.length,
    retryAfterSeconds: 0,
  };
}

/** Everyone together may use this many times one reader's share, so a made-up address cannot spend without end. */
const EVERYONE = 25;

/** Buckets that spend Sarvam credits or create shared palaces are counted in Redis when configured. */
const SHARED_BUCKETS = new Set<RateLimitBucket>([
  "turn",
  "ask",
  "follow",
  "act",
  "explain",
  "speak",
  "answer",
  "know",
  "transcribe",
  "translate",
  "note",
  "ingestStart",
  "compile",
  "furnish",
  "citadelMake",
]);

async function checkRedisRateLimit(
  config: RedisConfig,
  bucket: RateLimitBucket,
  ip: string,
  now: number,
): Promise<RateLimitResult | null> {
  const { limit, windowMs } = RATE_LIMITS[bucket];
  const windowId = Math.floor(now / windowMs);
  const ttlSec = Math.ceil(windowMs / 1000) + 1;
  const retryAfterSeconds = Math.max(1, Math.ceil(((windowId + 1) * windowMs - now) / 1000));
  const cleanIp = (ip || "unknown").slice(0, 64);
  const ownKey = `limn:rl:${bucket}:${cleanIp}:${windowId}`;
  const allKey = `limn:rl:${bucket}:everyone:${windowId}`;

  try {
    return await withTimeout(REDIS_LIMIT_TIMEOUT_MS, async (signal) => {
      const [ownRaw] = await redisPipeline(
        config,
        [
          ["INCR", ownKey],
          ["EXPIRE", ownKey, ttlSec],
        ],
        { timeoutMs: REDIS_LIMIT_TIMEOUT_MS, signal },
      );
      const ownCount = Number(ownRaw);
      if (!Number.isFinite(ownCount)) throw new Error("Invalid counter.");
      if (ownCount > limit) {
        return { allowed: false, remaining: 0, retryAfterSeconds };
      }
      const [allRaw] = await redisPipeline(
        config,
        [
          ["INCR", allKey],
          ["EXPIRE", allKey, ttlSec],
        ],
        { timeoutMs: REDIS_LIMIT_TIMEOUT_MS, signal },
      );
      const allCount = Number(allRaw);
      if (!Number.isFinite(allCount)) throw new Error("Invalid counter.");
      if (allCount > limit * EVERYONE) {
        return { allowed: false, remaining: 0, retryAfterSeconds };
      }
      return {
        allowed: true,
        remaining: Math.max(0, limit - ownCount),
        retryAfterSeconds: 0,
      };
    });
  } catch {
    // Fall back to the in-memory limit rather than opening the gate when Redis is slow or unreachable.
    return null;
  }
}

export async function assertRateLimit(req: Request, bucket: RateLimitBucket): Promise<void> {
  const ip = getClientIp(req);
  const now = Date.now();
  const config = SHARED_BUCKETS.has(bucket) ? redisConfig() : null;
  const shared = config ? await checkRedisRateLimit(config, bucket, ip, now) : null;
  let result: RateLimitResult;
  if (shared) {
    result = shared;
  } else {
    const own = checkRateLimit(bucket, ip, now);
    result = own.allowed ? checkRateLimit(bucket, "everyone", now, EVERYONE) : own;
  }
  if (!result.allowed) {
    throw new HttpError(
      429,
      "RATE_LIMITED",
      "Too many requests. Please wait a moment and try again.",
      { "Retry-After": String(result.retryAfterSeconds) },
    );
  }
}

export function resetRateLimits(): void {
  buckets.clear();
  state.lastPrunedAt = 0;
}
