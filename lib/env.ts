import { parseServerEnv, type ServerEnv } from "./env-schema";

/**
 * Server-side environment, validated once when first imported.
 * Each variable is read by name so Next.js can keep cache entries
 * reusable across deploys (see "use cache: remote" docs).
 */
export const env: ServerEnv = parseServerEnv({
  NODE_ENV: process.env.NODE_ENV,
  SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  DATABASE_URL: process.env.DATABASE_URL,
  UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
  ADMIN_EMAILS: process.env.ADMIN_EMAILS,
  EMAIL_FROM: process.env.EMAIL_FROM,
  RESEND_API_KEY: process.env.RESEND_API_KEY || undefined,
  SMTP_URL: process.env.SMTP_URL || undefined,
  UPLOADTHING_TOKEN: process.env.UPLOADTHING_TOKEN || undefined,
});
