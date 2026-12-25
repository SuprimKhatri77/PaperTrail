# Setup

Requirements: [Bun](https://bun.sh) and Docker.

```bash
bun install
cp .env.example .env.local      # local defaults match docker-compose.yml
bun run services:up             # Postgres, Redis (+ REST proxy), Mailpit
bun run db:migrate
bun run db:seed                 # Pokhara University → BCA, Classes 8, 10, 11 and 12
bun run dev                     # http://localhost:3010
```

The seed adds the catalog's structure only (a university, a program, a subject and some classes). It refuses to run
against a production database. Papers and notes are added through the admin (see [Admin](admin.md)); uploads need a Cloudflare
R2 dev bucket of your own (the `R2_*` values and `FILES_URL` in `.env.example`).

Local services use offset ports so they can run next to other projects:

| Service                        | URL                                                 |
| ------------------------------ | --------------------------------------------------- |
| App                            | http://localhost:3010                               |
| Postgres                       | `localhost:5433` (user, password, db: `papertrail`) |
| Redis REST proxy (Upstash API) | http://localhost:8079                               |
| Mailpit inbox                  | http://localhost:8026                               |

The database, its user and the Redis token are still named `papertrail`, the project's name before Hernehoraa.
They're local only, and renaming them would mean re-creating everyone's database.

## Scripts

| Script                                  | What it does                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------- |
| `bun run dev`                           | Dev server on port 3010                                                                     |
| `bun run build` / `bun run start`       | Production build and server                                                                 |
| `bun run lint`                          | ESLint                                                                                      |
| `bun run format` / `format:check`       | Prettier: format everything, or check it (a pre-commit hook formats and lints staged files) |
| `bun run typecheck`                     | Route types + `tsc --noEmit`                                                                |
| `bun run test`                          | Unit tests (Bun test runner)                                                                |
| `bun run e2e`                           | End-to-end tests (Playwright); see [Stack](stack.md#tests)                                  |
| `bun run db:generate`                   | Create a migration from schema changes                                                      |
| `bun run db:migrate`                    | Apply migrations                                                                            |
| `bun run db:migrate:deploy`             | Vercel build step: migrates on production deploys only                                      |
| `bun run db:seed`                       | Seed catalog structure for local development                                                |
| `bun run db:studio`                     | Drizzle Studio                                                                              |
| `bun run services:up` / `services:down` | Start or stop Docker services                                                               |
