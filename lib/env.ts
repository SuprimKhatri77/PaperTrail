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
  EMAIL_PROVIDER: process.env.EMAIL_PROVIDER || undefined,
  RESEND_API_KEY: process.env.RESEND_API_KEY || undefined,
  SMTP_HOST: process.env.SMTP_HOST || undefined,
  SMTP_PORT: process.env.SMTP_PORT || undefined,
  SMTP_USER: process.env.SMTP_USER || undefined,
  SMTP_PASSWORD: process.env.SMTP_PASSWORD || undefined,
  UPLOADTHING_TOKEN: process.env.UPLOADTHING_TOKEN || undefined,
  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID || undefined,
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID || undefined,
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY || undefined,
  R2_BUCKET: process.env.R2_BUCKET || undefined,
  FILES_URL: process.env.FILES_URL || undefined,
  TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined,
  TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY || undefined,
  CRON_SECRET: process.env.CRON_SECRET || undefined,
  ADMIN_MCP_TOKEN: process.env.ADMIN_MCP_TOKEN || undefined,
  REDIS_KEY_PREFIX: process.env.REDIS_KEY_PREFIX || undefined,
});
