# Stack

- **App:** Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4, Radix UI primitives,
  TanStack Query, Motion.
- **Data:** Postgres with Drizzle ORM. Search uses Postgres full-text search and `pg_trgm`.
- **Cache and rate limits:** Upstash Redis (locally, a Redis container behind an Upstash-compatible REST proxy).
- **Auth:** Better Auth, for admins only (see [Admin](admin.md)).
- **Files:** Cloudflare R2 stores the papers and notes, through its S3 API signed by `aws4fetch` (`lib/storage/r2.ts`).
  Older files are still on UploadThing until they are copied over.
- **PDF pages:** `pdfjs-dist` draws a paper's pages on phones, where an embedded PDF viewer doesn't work well.
- **Captcha:** Cloudflare Turnstile on students' uploads (`lib/turnstile.ts`), with caps on what they can store
  (`lib/submissions/student-storage.ts`).
- **Email:** Nodemailer over SMTP, or Resend.
- **Errors:** Sentry (off when `NEXT_PUBLIC_SENTRY_DSN` is empty). `@sentry/nextjs` is imported lazily, on the first
  error, because under Bun (the tests) it resolves to a build that needs `@sentry/bun`.
- **Page views:** Vercel Web Analytics and Umami Cloud.
- **The writer:** TipTap for text, Excalidraw for diagrams, Paged.js for the print preview and PDF, `docx` for the Word
  file (see [The writer](project-docs.md)).
- **Tooling:** Bun (package manager, scripts, unit tests), Playwright, ESLint, Prettier, Husky with lint-staged.

## Project layout

```
app/              routes: (landing) = home page, (site) = public catalog, (workspace) = the writer, admin/
components/       shared UI (components/ui = primitives, site/ = catalog pages, project-docs/ = the writer)
lib/              env, database, redis, auth, email, helpers
lib/db/schema/    Drizzle tables
lib/catalog/      catalog queries, paths, validation and helpers
lib/project-docs/ the writer's model, formats, outlines, diagrams and exports
lib/storage/      R2 and UploadThing storage, quotas and cleanup
cache-handlers/   Redis cache handler for 'use cache: remote'
scripts/          migrate and seed
drizzle/          generated migrations
e2e/              Playwright specs
```

## Catalog

```
University → Program → term (semester or year number) → Subject
School class → Subject

Subject → Resource (question paper, note or syllabus) → files (one PDF, or images as pages)
```

Deletes are restricted along the hierarchy, so removing a parent never silently removes uploads. The schema is in
`lib/db/schema/catalog.ts`.

## Caching

Public catalog reads (`lib/catalog/queries.ts`) use `'use cache: remote'`. Entries are stored in Redis by
`cache-handlers/redis.mjs` and tagged `catalog`; admin writes call `updateTag("catalog")`. Set `PT_DEBUG_CACHE=1` to
log hits, misses and invalidations.

In the browser, a hand-written service worker (`public/sw.js`, registered in production only) keeps what a student
opened for offline use: pages network first (a saved copy after 4 s or with no network, then `/offline`), built
assets cache first, and paper files cache first up to 100 MB. It never touches `/admin`, `/api`, POSTs or RSC
requests. PDFs are linked as `/stored/<key>` (files on R2) or `/files/<app>/<key>` (older UploadThing files) (`lib/storage/file-href.ts`) so the worker can serve them in an
iframe or a new tab; without it, that route redirects to the storage host. To ship a change to what a cache stores, bump
that cache's version in `sw.js`.

## Tests

- **Unit tests** sit next to the code as `*.test.ts` and run with `bun run test`.
- **End-to-end tests** are `e2e/*.e2e.ts` (not `*.spec.ts`, which `bun test` would pick up). `bun run e2e` resets
  the `papertrail_e2e` database, seeds it with the catalog and one admin, builds the app, serves it on port 3020 and
  runs the specs in the installed Chrome. Run some of them with `bun run e2e -- e2e/public.e2e.ts -g "<test name>"`.
- **CI** (`.github/workflows/ci.yml`) checks the formatting, lints, typechecks, migrates, runs the unit tests, builds
  and runs the end-to-end tests on every pull request.
