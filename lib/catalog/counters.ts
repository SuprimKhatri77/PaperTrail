import "server-only";

import { createHmac } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { redis, redisKey } from "@/lib/redis";

/*
 * View and download counters.
 *
 * Each hit is one Redis script call: a per-visitor rate limit, a dedupe key
 * (same visitor, same resource, within a window) and a HINCRBY into a pending
 * hash. Pending counts are flushed to Postgres in one UPDATE at most once a
 * minute, by whichever request wins the flush lock, so a busy page never
 * writes a row per view.
 *
 * Visitors are identified by an HMAC of their IP; raw IPs are never stored.
 * All keys share the {pt:counters} hash tag so the scripts touch one slot
 * (a prefix before the tag doesn't change the slot).
 */

export type CounterEvent = "view" | "download";

const PENDING = redisKey("{pt:counters}:pending");
const FLUSHING = redisKey("{pt:counters}:flushing");
const FLUSH_LOCK = redisKey("{pt:counters}:lock");
const FLUSH_INTERVAL_SECONDS = 60;

const DEDUPE_SECONDS: Record<CounterEvent, number> = { view: 30 * 60, download: 10 * 60 };
const RATE_WINDOW_SECONDS = 10 * 60;
const RATE_MAX = 200;

const FIELD_PREFIX: Record<CounterEvent, string> = { view: "v:", download: "d:" };

// KEYS: rate, seen, pending. ARGV: rate window, rate max, seen ttl, field.
// Returns 1 when counted, 0 when deduped or rate limited.
const HIT_SCRIPT = `
local hits = redis.call("INCR", KEYS[1])
if hits == 1 then redis.call("EXPIRE", KEYS[1], ARGV[1]) end
if hits > tonumber(ARGV[2]) then return 0 end
if not redis.call("SET", KEYS[2], "1", "NX", "EX", ARGV[3]) then return 0 end
redis.call("HINCRBY", KEYS[3], ARGV[4], 1)
return 1
`;

// KEYS: pending, flushing. A batch left in flushing by a failed flush is
// retried before a new one is taken, so counts are not lost on a DB error.
const TAKE_BATCH_SCRIPT = `
if redis.call("EXISTS", KEYS[2]) == 0 then
  if redis.call("EXISTS", KEYS[1]) == 0 then return {} end
  redis.call("RENAME", KEYS[1], KEYS[2])
end
return redis.call("HGETALL", KEYS[2])
`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isResourceId(value: string) {
  return UUID.test(value);
}

export function visitorKey(ip: string) {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(ip).digest("base64url").slice(0, 22);
}

/** Counts one hit. Returns whether it was counted. Never throws. */
export async function recordHit(event: CounterEvent, resourceId: string, visitor: string) {
  try {
    const counted = await redis.eval(
      HIT_SCRIPT,
      [
        redisKey(`{pt:counters}:rate:${visitor}`),
        redisKey(`{pt:counters}:seen:${event}:${visitor}:${resourceId}`),
        PENDING,
      ],
      [String(RATE_WINDOW_SECONDS), String(RATE_MAX), String(DEDUPE_SECONDS[event]), FIELD_PREFIX[event] + resourceId],
    );
    return counted === 1;
  } catch (error) {
    console.error("[counters] hit failed", error);
    return false;
  }
}

type Totals = Map<string, { views: number; downloads: number }>;

/** Folds a flat HGETALL result ("v:<id>", n, "d:<id>", n, …) into per-resource totals. */
export function parseBatch(raw: unknown): Totals {
  const totals: Totals = new Map();
  const entries: [string, unknown][] = Array.isArray(raw)
    ? Array.from({ length: Math.floor(raw.length / 2) }, (_, i) => [String(raw[i * 2]), raw[i * 2 + 1]])
    : Object.entries((raw ?? {}) as Record<string, unknown>);

  for (const [field, value] of entries) {
    const event = field.startsWith("v:") ? "views" : field.startsWith("d:") ? "downloads" : null;
    const id = field.slice(2);
    const count = Number(value);
    if (!event || !isResourceId(id) || !Number.isSafeInteger(count) || count <= 0) continue;
    const row = totals.get(id) ?? { views: 0, downloads: 0 };
    row[event] += count;
    totals.set(id, row);
  }
  return totals;
}

/**
 * Moves pending counts into Postgres if no other request did so within the
 * last minute. Unknown ids simply match no row. If the process dies between
 * the UPDATE and the DEL, that batch is applied twice: an accepted
 * over-count for a popularity number.
 */
export async function flushCountersIfDue() {
  try {
    const acquired = await redis.set(FLUSH_LOCK, "1", { nx: true, ex: FLUSH_INTERVAL_SECONDS });
    if (!acquired) return;

    const totals = parseBatch(await redis.eval(TAKE_BATCH_SCRIPT, [PENDING, FLUSHING], []));
    if (totals.size > 0) {
      const values = sql.join(
        [...totals].map(([id, row]) => sql`(${id}::uuid, ${row.views}::int, ${row.downloads}::int)`),
        sql`, `,
      );
      // Raw SQL on purpose: counters must not bump updated_at.
      await db.execute(sql`
        update resources as r
        set view_count = r.view_count + v.views,
            download_count = r.download_count + v.downloads
        from (values ${values}) as v(id, views, downloads)
        where r.id = v.id
      `);
    }
    await redis.del(FLUSHING);
  } catch (error) {
    console.error("[counters] flush failed", error);
  }
}
