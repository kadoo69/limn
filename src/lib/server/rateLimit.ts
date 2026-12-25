import "server-only";

import { getClientIp, HttpError } from "./http";

const TEN_SECONDS_MS = 10 * 1000;
const TEN_MINUTES_MS = 10 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const MAX_TRACKED_KEYS = 2_000;

export const RATE_LIMITS = {
  turn: { limit: 40, windowMs: TEN_MINUTES_MS },
  ask: { limit: 40, windowMs: TEN_MINUTES_MS },
  follow: { limit: 120, windowMs: TEN_MINUTES_MS },
  act: { limit: 120, windowMs: TEN_MINUTES_MS },
  explain: { limit: 40, windowMs: TEN_MINUTES_MS },
  // A chapter read aloud takes a line every few seconds.
  speak: { limit: 150, windowMs: TEN_MINUTES_MS },
  answer: { limit: 40, windowMs: TEN_MINUTES_MS },
  know: { limit: 30, windowMs: TEN_MINUTES_MS },
  transcribe: { limit: 150, windowMs: TEN_MINUTES_MS },
  translate: { limit: 60, windowMs: TEN_MINUTES_MS },
  note: { limit: 80, windowMs: TEN_MINUTES_MS },
  ingestStart: { limit: 18, windowMs: ONE_HOUR_MS },
  ingestStatus: { limit: 300, windowMs: TEN_MINUTES_MS },
  compile: { limit: 12, windowMs: ONE_HOUR_MS },
  // Once for each chapter that was compiled, and a few more tries.
  furnish: { limit: 16, windowMs: ONE_HOUR_MS },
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

const buckets = new Map<string, WindowEntry>();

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

  if (buckets.size > MAX_TRACKED_KEYS) {
    pruneExpired(now);
  }

  const cutoff = now - rule.windowMs;
  const existing = buckets.get(key);
  const timestamps = existing ? existing.timestamps.filter((t) => t > cutoff) : [];

  if (timestamps.length >= rule.limit) {
    const oldest = timestamps[0] ?? now;
    const retryMs = Math.max(1_000, oldest + rule.windowMs - now);
    buckets.set(key, { timestamps, windowMs: rule.windowMs });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryMs / 1000),
    };
  }

  timestamps.push(now);
  buckets.set(key, { timestamps, windowMs: rule.windowMs });
  return {
    allowed: true,
    remaining: rule.limit - timestamps.length,
    retryAfterSeconds: 0,
  };
}

/** Everyone together may use this many times one reader's share, so a made-up address cannot spend without end. */
const EVERYONE = 25;

export function assertRateLimit(req: Request, bucket: RateLimitBucket): void {
  const own = checkRateLimit(bucket, getClientIp(req));
  const result = own.allowed ? checkRateLimit(bucket, "everyone", Date.now(), EVERYONE) : own;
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
}
