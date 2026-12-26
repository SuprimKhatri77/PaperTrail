import "server-only";

import { z } from "zod";

import { redisRateLimitStorage } from "@/lib/auth/rate-limit";
import { redis, redisKey } from "@/lib/redis";
import { visitorOf } from "@/lib/requests/limits";
import { isProductionSite } from "@/lib/site";
import type { CodeRefusal } from "./rules";

/*
 * What the code routes share: the body's limits, the per-visitor limits, and the answers. A visitor is an IP, and a
 * whole college's Wi-Fi, or a mobile network's shared address, can be one: the caps are set for a crowd, not one
 * student. Wrong codes are what guessing looks like: even 60 an hour leaves a 60-bit code hopeless to guess (about
 * half a million tries a year against 10^18), while a lab full of students mistyping codes from their payment
 * messages doesn't lock everyone out. Every request counts toward a looser cap (the Write with AI menu fetches its
 * prompt when it opens), so students who work normally never meet either.
 */

export const codeRequestLimit = { window: 60 * 60, max: 1000 };
export const wrongCodeLimit = { window: 60 * 60, max: 60 };
const wrongCodeKey = (visitor: string) => redisKey(`pt:ratelimit:code-miss:${visitor}`);

/** Counts a wrong code (unknown or malformed) against the visitor. */
export async function recordWrongCode(headers: Headers) {
  await redisRateLimitStorage.consume(`code-miss:${visitorOf(headers)}`, wrongCodeLimit);
}

async function tooManyWrongCodes(headers: Headers) {
  try {
    return Number((await redis.get(wrongCodeKey(visitorOf(headers)))) ?? 0) >= wrongCodeLimit.max;
  } catch {
    // Redis down: let it through, as the other limits do.
    return false;
  }
}

/** A draft's text, without its pictures (they stay in the browser): far below Vercel's 4.5 MB request limit. */
export const maxBodyBytes = 3 * 1024 * 1024;

export const codeFields = {
  code: z.string().max(40),
  /** A random id the browser keeps (lib/codes/device.ts); only its keyed hash is stored. */
  deviceId: z.uuid(),
};

/** Staging, previews and local runs: files are always marked and never unlocked (lib/db/schema/codes.ts). */
export const stagingStamp = () => (isProductionSite() ? undefined : "STAGING - NOT FOR SUBMISSION");

/** The body as JSON, or a response to send instead (too big, too many attempts, not JSON). */
export async function readCodeRequest(request: Request): Promise<unknown | Response> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > maxBodyBytes) return Response.json({ error: "That draft is too big to send." }, { status: 413 });
  const limit = await redisRateLimitStorage.consume(`code-request:${visitorOf(request.headers)}`, codeRequestLimit);
  if (!limit.allowed || (await tooManyWrongCodes(request.headers))) {
    return Response.json(
      { error: "Too many tries. Wait a while and try again.", reason: "tooManyTries" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter ?? 3600) } },
    );
  }
  const text = await request.text();
  if (text.length > maxBodyBytes) return Response.json({ error: "That draft is too big to send." }, { status: 413 });
  try {
    return JSON.parse(text);
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
}

/** The refusal as an answer; a wrong code also counts against the visitor. */
export async function refused(request: Request, reason: CodeRefusal) {
  if (reason === "unknown" || reason === "malformed") await recordWrongCode(request.headers);
  return Response.json({ reason }, { status: reason === "malformed" ? 400 : 403 });
}
