import "server-only";

import { redisRateLimitStorage } from "@/lib/auth/rate-limit";
import { visitorKey } from "@/lib/catalog/counters";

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

function visitorOf(headers: Headers) {
  // Vercel sets x-real-ip / x-forwarded-for itself; locally both are absent.
  const ip = headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  return visitorKey(ip);
}

/** Counts one sent paper; `allowed: false` once over the limit, with seconds to wait. */
export function consumeSubmission(headers: Headers) {
  return redisRateLimitStorage.consume(`submit:${visitorOf(headers)}`, submissionLimit);
}

/** Counts one upload request for a submission. */
export function consumeSubmissionUpload(headers: Headers) {
  return redisRateLimitStorage.consume(`submit-upload:${visitorOf(headers)}`, submissionUploadLimit);
}

/** "Slow down, topper" with when to come back, for both limits. */
export function tooManyMessage(retryAfterSeconds: number | null) {
  const minutes = Math.max(1, Math.ceil((retryAfterSeconds ?? 60) / 60));
  return `Slow down, topper: that's a lot of papers for one hour. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
