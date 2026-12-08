import { parseServerEnv, type ServerEnv } from "./env-schema";

/**
 * Server-side environment, validated once when first imported.
 * Each variable is read by name so Next.js can keep cache entries
 * reusable across deploys (see "use cache: remote" docs).
 */
export const env: ServerEnv = parseServerEnv({
  NODE_ENV: process.env.NODE_ENV,
  DATABASE_URL: process.env.DATABASE_URL,
  UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
});
