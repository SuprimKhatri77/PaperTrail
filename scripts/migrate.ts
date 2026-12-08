/**
 * Applies pending Drizzle migrations from ./drizzle.
 *
 *   bun scripts/migrate.ts            always migrate (local, CI)
 *   bun scripts/migrate.ts --deploy   Vercel build step: migrate on production
 *                                     deploys only; previews skip unless
 *                                     MIGRATE_ON_PREVIEW=1 (use it only when
 *                                     previews have their own database)
 *
 * A Postgres advisory lock keeps two concurrent deploys from migrating at once.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const MIGRATION_LOCK_ID = 727_001;

const deployMode = process.argv.includes("--deploy");
const vercelEnv = process.env.VERCEL_ENV;

if (deployMode && vercelEnv && vercelEnv !== "production" && process.env.MIGRATE_ON_PREVIEW !== "1") {
  console.log(`[migrate] Skipping migrations on a ${vercelEnv} deploy (set MIGRATE_ON_PREVIEW=1 to run them).`);
  process.exit(0);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("[migrate] DATABASE_URL is not set");
  process.exit(1);
}

const client = postgres(url, { max: 1, onnotice: () => {} });

try {
  await client`select pg_advisory_lock(${MIGRATION_LOCK_ID})`;
  const started = performance.now();
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  console.log(`[migrate] Up to date (${Math.round(performance.now() - started)} ms)`);
} catch (error) {
  console.error("[migrate] Failed:", error);
  process.exitCode = 1;
} finally {
  await client`select pg_advisory_unlock(${MIGRATION_LOCK_ID})`.catch(() => {});
  await client.end();
}
