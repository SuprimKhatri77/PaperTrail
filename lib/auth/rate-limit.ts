import "server-only";

import type { BetterAuthRateLimitStorage } from "@better-auth/core";

import { redis, redisKey } from "@/lib/redis";

// Fixed window: the first hit sets the expiry; INCR and EXPIRE run atomically
// in one script so concurrent requests cannot slip past the limit.
const CONSUME_SCRIPT = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then redis.call("EXPIRE", KEYS[1], ARGV[1]) end
local ttl = redis.call("TTL", KEYS[1])
return { count, ttl }
`;

export const redisRateLimitStorage: BetterAuthRateLimitStorage = {
  async consume(key, rule) {
    try {
      const [count, ttl] = (await redis.eval(
        CONSUME_SCRIPT,
        [redisKey(`pt:ratelimit:${key}`)],
        [String(rule.window)],
      )) as [number, number];
      if (count <= rule.max) return { allowed: true, retryAfter: null };
      return { allowed: false, retryAfter: Math.max(ttl, 1) };
    } catch (error) {
      // Redis outage: fail open rather than lock admins out; logged for follow-up.
      console.error("[rate-limit] Redis unavailable, allowing request", error);
      return { allowed: true, retryAfter: null };
    }
  },
};
