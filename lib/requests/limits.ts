import "server-only";

import { redisRateLimitStorage } from "@/lib/auth/rate-limit";
import { visitorKey } from "@/lib/catalog/counters";
import { redis, redisKey } from "@/lib/redis";

/*
 * "Request this paper": each visitor counts once per subject and year, and
 * may ask for only so many in an hour. The visitor is a keyed hash of the
 * IP (as for counters and submissions), and it lives in Redis only: the
 * paper_requests table keeps counts, never who asked.
 */

/** Requests a visitor may make per hour, across subjects. */
export const paperRequestLimit = { window: 60 * 60, max: 30 };

/** How long one visitor's request for a subject-year is remembered. */
const REMEMBER_SECONDS = 180 * 24 * 60 * 60;

export function visitorOf(headers: Headers) {
  // Vercel sets x-real-ip / x-forwarded-for itself; locally both are absent.
  const ip = headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  return visitorKey(ip);
}

export function consumePaperRequest(visitor: string) {
  return redisRateLimitStorage.consume(`paper-request:${visitor}`, paperRequestLimit);
}

const seenKey = (visitor: string, subjectId: string, year: number) =>
  redisKey(`pt:paper-request:${visitor}:${subjectId}:${year}`);

/** True the first time this visitor asks for this subject-year; false after. Throws if Redis is down. */
export async function firstTimeAsking(visitor: string, subjectId: string, year: number) {
  const set = await redis.set(seenKey(visitor, subjectId, year), 1, { nx: true, ex: REMEMBER_SECONDS });
  return set === "OK";
}

/** Undoes firstTimeAsking when the count couldn't be saved, so the visitor can try again. */
export async function forgetAsking(visitor: string, subjectId: string, year: number) {
  await redis.del(seenKey(visitor, subjectId, year)).catch(() => {});
}
