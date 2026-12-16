# PaperTrail

Past-year question papers and notes for university and school students,
organised by university → program → semester/year → subject, or class → subject.

## Stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Tailwind CSS 4 ·
Drizzle ORM + Postgres · Upstash Redis · TanStack Query · Bun

## Local development

Requirements: [Bun](https://bun.sh) and Docker.

```bash
bun install
cp .env.example .env.local      # local defaults match docker-compose.yml
bun run services:up             # Postgres, Redis (+ REST proxy), Mailpit
bun run db:migrate
bun run db:seed                 # Pokhara University → BCA, Classes 8–12
bun run dev                     # http://localhost:3010
```

Local services use offset ports so they can run next to other projects:

| Service                        | URL                                                 |
| ------------------------------ | --------------------------------------------------- |
| App                            | http://localhost:3010                               |
| Postgres                       | `localhost:5433` (user, password, db: `papertrail`) |
| Redis REST proxy (Upstash API) | http://localhost:8079                               |
| Mailpit inbox                  | http://localhost:8026                               |

## Scripts

| Script                                  | What it does                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------- |
| `bun run dev`                           | Dev server on port 3010                                                                     |
| `bun run build` / `bun run start`       | Production build and server                                                                 |
| `bun run lint`                          | ESLint                                                                                      |
| `bun run format` / `format:check`       | Prettier: format everything, or check it (a pre-commit hook formats and lints staged files) |
| `bun run typecheck`                     | Route types + `tsc --noEmit`                                                                |
| `bun run test`                          | Unit tests (Bun test runner)                                                                |
| `bun run db:generate`                   | Create a migration from schema changes                                                      |
| `bun run db:migrate`                    | Apply migrations                                                                            |
| `bun run db:migrate:deploy`             | Vercel build step: migrates on production deploys only                                      |
| `bun run db:seed`                       | Seed catalog structure for local development                                                |
| `bun run db:studio`                     | Drizzle Studio                                                                              |
| `bun run services:up` / `services:down` | Start or stop Docker services                                                               |

## Admin access

Admins sign in at `/admin/sign-in` with email and password (Better Auth). Only emails listed in
`ADMIN_EMAILS` can create an account, and the list is checked on every admin request, so removing
an email revokes access straight away. New accounts confirm their email first; locally every email
lands in Mailpit at http://localhost:8026.

### Email in production

`EMAIL_PROVIDER` chooses how mail goes out; switching later is a one-line change.

- **Gmail over SMTP** (`EMAIL_PROVIDER=smtp`, no domain needed):
  1. Turn on 2-Step Verification for the Google account.
  2. Create an app password at https://myaccount.google.com/apppasswords and copy the 16 characters
     (without the spaces).
  3. Set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER=<the Gmail address>`,
     `SMTP_PASSWORD=<the app password>` and `EMAIL_FROM="PaperTrail <the Gmail address>"`. Gmail
     rewrites any other sender to the account's address.
- **Resend** (`EMAIL_PROVIDER=resend`): set `RESEND_API_KEY` and an `EMAIL_FROM` on a domain verified
  in Resend.

Set `NEXT_PUBLIC_SITE_URL` to the deployed URL (e.g. `https://<project>.vercel.app`) so links in emails
point there.

## Caching

Public catalog reads (`lib/catalog/queries.ts`) use `'use cache: remote'`. Entries are stored in
Redis by `cache-handlers/redis.mjs` and tagged `catalog`; admin writes call `updateTag("catalog")`.
Set `PT_DEBUG_CACHE=1` to log hits, misses and invalidations.

## Deploying (Vercel)

`vercel.json` runs `bun run db:migrate:deploy && bun run build`. Migrations run on production
deploys only (under an advisory lock). Preview deploys skip them unless `MIGRATE_ON_PREVIEW=1`
is set, which should only be done when previews use their own database.

## Project layout

```
app/              routes ((site) = public pages)
components/       shared UI (components/ui = primitives)
lib/              env, database, redis, helpers
lib/db/schema/    Drizzle tables
lib/catalog/      catalog queries, validation and helpers
cache-handlers/   Redis cache handler for 'use cache: remote'
scripts/          migrate and seed
drizzle/          generated migrations
```
