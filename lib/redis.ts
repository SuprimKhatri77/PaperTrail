import "server-only";

import { Redis } from "@upstash/redis";

import { env } from "@/lib/env";

// Upstash in production; locally the serverless-redis-http container
// exposes the same REST API in front of Redis (see docker-compose.yml).
export const redis = new Redis({
  url: env.UPSTASH_REDIS_REST_URL,
  token: env.UPSTASH_REDIS_REST_TOKEN,
});
