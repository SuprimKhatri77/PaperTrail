# Deploying

The site runs on Vercel.

## Build and migrations

`vercel.json` runs `bun run db:migrate:deploy && bun run build`. Migrations run on production deploys only (under an
advisory lock). Preview deploys skip them unless `MIGRATE_ON_PREVIEW=1` is set, which should only be done when
previews use their own database.

## Environment variables

`.env.example` lists them all, with comments. In production:

| Variable                                                                                           | What for                                                                              |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`                                                                             | The site's public URL: canonical links, the sitemap, share images and links in emails |
| `DATABASE_URL`                                                                                     | Postgres                                                                              |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                               | Redis, for the cache and rate limits                                                  |
| `BETTER_AUTH_SECRET`                                                                               | Signs admin sessions (`openssl rand -base64 32`)                                      |
| `ADMIN_EMAILS`                                                                                     | Who may create an admin account (comma-separated)                                     |
| `EMAIL_PROVIDER`, `EMAIL_FROM` and the SMTP or Resend settings                                     | Admin emails (see [Admin](admin.md#email-in-production))                              |
| `UPLOADTHING_TOKEN`                                                                                | File storage                                                                          |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`                                           | Cloudflare Turnstile (a captcha) on the "send a paper" upload; both or neither        |
| `CRON_SECRET`                                                                                      | Vercel Cron sends it to `/api/cron/*` (`openssl rand -hex 32`)                        |
| `NEXT_PUBLIC_SENTRY_DSN` (and, at build time, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`) | Error reporting and source maps; leave the DSN empty to turn it off                   |

## Cron

`/api/cron/clean-uploads` runs daily at 03:00 UTC (`vercel.json` `crons`). It removes uploads an admin never saved
into a paper or note, from storage and from the database.

## Moving to a new domain

1. Add the domain to the Vercel project and point its DNS there.
2. Set `NEXT_PUBLIC_SITE_URL` to it and redeploy, so canonical links, the sitemap and share images use it.
3. Add the site to Google Search Console and submit `/sitemap.xml`.
