import "server-only";

import { redisRateLimitStorage } from "@/lib/auth/rate-limit";
import { visitorKey } from "@/lib/catalog/counters";

/**
 * Searches a visitor may run per minute, shared by the search page and the
 * palette's /api/search. Uncached queries scan the catalog, so a script
 * cycling random queries would otherwise keep Postgres busy.
 */
export const searchLimit = { window: 60, max: 60 };

/** Counts one search; `allowed: false` once over the limit, with seconds to wait. */
export function consumeSearch(headers: Headers) {
  // Vercel sets x-real-ip / x-forwarded-for itself; locally both are absent.
  const ip = headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  return redisRateLimitStorage.consume(`search:${visitorKey(ip)}`, searchLimit);
}
