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
bun run dev                     # http://localhost:3010
```

Local services use offset ports so they can run next to other projects:

| Service | URL |
| --- | --- |
| App | http://localhost:3010 |
| Postgres | `localhost:5433` (user, password, db: `papertrail`) |
| Redis REST proxy (Upstash API) | http://localhost:8079 |
| Mailpit inbox | http://localhost:8026 |

## Scripts

| Script | What it does |
| --- | --- |
| `bun run dev` | Dev server on port 3010 |
| `bun run build` / `bun run start` | Production build and server |
| `bun run lint` | ESLint |
| `bun run typecheck` | Route types + `tsc --noEmit` |
| `bun run test` | Unit tests (Bun test runner) |
| `bun run db:generate` | Create a migration from schema changes |
| `bun run db:migrate` | Apply migrations |
| `bun run db:studio` | Drizzle Studio |
| `bun run services:up` / `services:down` | Start or stop Docker services |

## Project layout

```
app/              routes ((site) = public pages)
components/       shared UI (components/ui = primitives)
lib/              env, database, redis, helpers
lib/db/schema/    Drizzle tables
drizzle/          generated migrations
```
