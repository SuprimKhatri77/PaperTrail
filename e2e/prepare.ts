/**
 * Resets the e2e database and seeds what the specs need: the catalog from
 * scripts/seed.ts and one verified admin account.
 *
 *   bun e2e/prepare.ts
 *
 * It empties every table, so it refuses any database that isn't on this
 * machine, and outside GitHub Actions any whose name doesn't end in "_e2e".
 */
import { spawnSync } from "node:child_process";

import { hashPassword } from "better-auth/crypto";
import postgres from "postgres";

import { admin, ci, databaseUrl } from "./env";

const url = new URL(databaseUrl);
const name = url.pathname.slice(1);
// CI=1 alone is easy to set by hand, so only GitHub Actions may reset a
// database without the _e2e suffix (its throwaway service container).
const throwaway = name.endsWith("_e2e") || process.env.GITHUB_ACTIONS === "true";
if (!["localhost", "127.0.0.1"].includes(url.hostname) || !throwaway) {
  console.error(`[e2e] Refusing to reset ${url.hostname}/${name}: only a local *_e2e database (or CI's) can be reset.`);
  process.exit(1);
}

if (!ci) {
  // Create the database on first run, from the server's default database.
  const server = postgres({ ...connectionOptions(url), database: "postgres" });
  const [exists] = await server`select 1 from pg_database where datname = ${name}`;
  if (!exists) await server.unsafe(`create database "${name}"`);
  await server.end();
}

run("bun", ["scripts/migrate.ts"]);

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
const tables = await sql<{ name: string }[]>`select tablename as name from pg_tables where schemaname = 'public'`;
if (tables.length) await sql.unsafe(`truncate ${tables.map((table) => `"${table.name}"`).join(", ")} cascade`);

run("bun", ["scripts/seed.ts"]);

const [user] = await sql<{ id: string }[]>`
  insert into "user" (name, email, email_verified)
  values (${admin.name}, ${admin.email}, true)
  returning id`;
await sql`
  insert into account (user_id, account_id, provider_id, password)
  values (${user.id}, ${user.id}, 'credential', ${await hashPassword(admin.password)})`;
await sql.end();

console.log(`[e2e] ${name} is ready`);

function run(command: string, args: string[]) {
  const result = spawnSync(command, args, { stdio: "inherit", env: { ...process.env, DATABASE_URL: databaseUrl } });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function connectionOptions(target: URL) {
  return {
    host: target.hostname,
    port: Number(target.port || 5432),
    username: decodeURIComponent(target.username),
    password: decodeURIComponent(target.password),
  };
}
