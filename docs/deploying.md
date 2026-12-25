# Deploying

The site runs on Vercel.

## Build and migrations

`vercel.json` runs `bun run db:migrate:deploy && bun run build`. Migrations run on production deploys only (under an
advisory lock). Preview deploys skip them unless `MIGRATE_ON_PREVIEW=1` is set, which should only be done when
previews use their own database.

Only `main` (production) and `staging` deploy (`git.deploymentEnabled` in `vercel.json`). The Hobby plan allows 100
deployments a day, and every pushed feature branch used to start one; on 25 Dec a night of PRs used them up and staging
stopped deploying for a day. Check a feature branch on staging, after merging it there.

## Environment variables

`.env.example` lists them all, with comments. In production:

| Variable                                                                                           | What for                                                                                                                        |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`                                                                             | The site's public URL: canonical links, the sitemap, share images and links in emails                                           |
| `DATABASE_URL`                                                                                     | Postgres                                                                                                                        |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                               | Redis, for the cache and rate limits                                                                                            |
| `BETTER_AUTH_SECRET`                                                                               | Signs admin sessions (`openssl rand -base64 32`)                                                                                |
| `ADMIN_EMAILS`                                                                                     | Who may create an admin account (comma-separated)                                                                               |
| `EMAIL_PROVIDER`, `EMAIL_FROM` and the SMTP or Resend settings                                     | Admin emails (see [Admin](admin.md#email-in-production))                                                                        |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `FILES_URL`              | Cloudflare R2, where papers and notes are stored; all five together (`FILES_URL` is the bucket's `files…hernehoraa.com` domain) |
| `UPLOADTHING_TOKEN`                                                                                | Older files, still on UploadThing until they are copied to R2                                                                   |
| `ADMIN_MCP_TOKEN`                                                                                  | Bearer token of the admin's MCP server (see [Admin MCP server](admin-mcp.md)); without it `/api/mcp` answers 404                |
| `RESEND_API_KEY`                                                                                   | Resend, when `EMAIL_PROVIDER=resend`                                                                                            |
| `NEXT_PUBLIC_UMAMI_WEBSITE_ID`                                                                     | Umami Cloud page views; leave empty to turn tracking off                                                                        |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`                                           | Cloudflare Turnstile (a captcha) on the "send a paper" upload; both or neither                                                  |
| `CRON_SECRET`                                                                                      | Vercel Cron sends it to `/api/cron/*` (`openssl rand -hex 32`)                                                                  |
| `NEXT_PUBLIC_SENTRY_DSN` (and, at build time, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`) | Error reporting and source maps; leave the DSN empty to turn it off                                                             |

Vercel Web Analytics needs no variable: it counts page views on Vercel's own deploys. `SITE_URL`, `VERCEL_ENV`
and `REDIS_KEY_PREFIX` are set by the environment (`REDIS_KEY_PREFIX` only keeps local e2e runs apart); you don't set
them in production.

## Cron

`/api/cron/clean-uploads` runs daily at 03:00 UTC (`vercel.json` `crons`). It removes uploads an admin never saved
into a paper or note, from storage and from the database. `/api/cron/indexnow` runs daily at 04:00 UTC and tells
IndexNow about new, changed and removed pages (production only).

## Moving to a new domain

1. Add the domain to the Vercel project and point its DNS there.
2. Set `NEXT_PUBLIC_SITE_URL` to it and redeploy, so canonical links, the sitemap and share images use it.
3. Add the site to Google Search Console and submit `/sitemap.xml`.
