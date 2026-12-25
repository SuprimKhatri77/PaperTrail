import "server-only";

import { redisRateLimitStorage } from "@/lib/auth/rate-limit";
import { visitorKey } from "@/lib/catalog/counters";
import { redis, redisKey } from "@/lib/redis";

/*
 * Per-visitor limits on sending papers in, in Redis (the same fixed-window
 * counter as sign-in and search). The visitor is a keyed hash of the IP, so
 * no address is stored. Enough for a senior with a stack of old papers; a
 * script filling the queue or the storage stops quickly.
 */

/** Papers or notes sent per hour. */
export const submissionLimit = { window: 60 * 60, max: 8 };

/** Upload requests per hour (one request carries a PDF or a set of photos; a failed send can be retried). */
export const submissionUploadLimit = { window: 60 * 60, max: 20 };

/**
 * Bytes uploaded per hour. A scanned paper is about 20–60 MB, and one upload
 * at most 30 photos of 5 MB; without it, 20 uploads an hour could be 3 GB.
 */
export const submissionBytesLimit = { window: 60 * 60, max: 200 * 1000 ** 2 };

/** The visitor's address, from Vercel's headers; null locally, where both are absent. */
export function visitorIp(headers: Headers) {
  return headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

function visitorOf(headers: Headers) {
  return visitorKey(visitorIp(headers) ?? "local");
}

/** Counts one sent paper; `allowed: false` once over the limit, with seconds to wait. */
export function consumeSubmission(headers: Headers) {
  return redisRateLimitStorage.consume(`submit:${visitorOf(headers)}`, submissionLimit);
}

/** Counts one upload request for a submission. */
export function consumeSubmissionUpload(headers: Headers) {
  return redisRateLimitStorage.consume(`submit-upload:${visitorOf(headers)}`, submissionUploadLimit);
}

// Like the request counter (lib/auth/rate-limit.ts), but by bytes: the first
// upload sets the expiry, and one that would pass the limit isn't counted.
const CONSUME_BYTES_SCRIPT = `
local bytes = tonumber(ARGV[2])
local total = redis.call("INCRBY", KEYS[1], bytes)
if total == bytes then redis.call("EXPIRE", KEYS[1], ARGV[1]) end
if total > tonumber(ARGV[3]) then redis.call("DECRBY", KEYS[1], bytes) end
local ttl = redis.call("TTL", KEYS[1])
return { total, ttl }
`;

/** Counts an upload's bytes; `allowed: false` if they'd pass the hour's limit, with seconds to wait. Fails open. */
export async function consumeSubmissionBytes(headers: Headers, bytes: number) {
  try {
    const [total, ttl] = (await redis.eval(
      CONSUME_BYTES_SCRIPT,
      [redisKey(`pt:ratelimit:submit-bytes:${visitorOf(headers)}`)],
      [String(submissionBytesLimit.window), String(bytes), String(submissionBytesLimit.max)],
    )) as [number, number];
    if (total <= submissionBytesLimit.max) return { allowed: true, retryAfter: null };
    return { allowed: false, retryAfter: Math.max(ttl, 1) };
  } catch (error) {
    console.error("[rate-limit] Redis unavailable, allowing upload", error);
    return { allowed: true, retryAfter: null };
  }
}

/** "Slow down, topper" with when to come back, for both limits. */
export function tooManyMessage(retryAfterSeconds: number | null) {
  const minutes = Math.max(1, Math.ceil((retryAfterSeconds ?? 60) / 60));
  return `Slow down, topper: that's a lot of papers for one hour. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
