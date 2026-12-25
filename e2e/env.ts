/**
 * Settings shared by the Playwright config, the prepare script and the specs.
 *
 * Locally the specs run against their own database (papertrail_e2e on the
 * docker compose Postgres) and their own production build on port 3020, so
 * the dev database and dev server are never touched. In CI they use the job's
 * database and the build from the earlier step.
 */
export const ci = Boolean(process.env.CI);

export const port = Number(process.env.E2E_PORT ?? (ci ? 3010 : 3020));
export const baseURL = `http://localhost:${port}`;

export const databaseUrl = ci
  ? process.env.DATABASE_URL!
  : (process.env.E2E_DATABASE_URL ?? "postgres://papertrail:papertrail@localhost:5433/papertrail_e2e");

export const admin = {
  name: "E2E Admin",
  email: "e2e-admin@example.com",
  password: "e2e-password-not-secret",
};

/** Host the faked UploadThing files (from before R2) claim to live on; the specs serve its files. */
export const fakeStorageOrigin = "https://e2e-storage.ufs.sh";

/** The faked R2 bucket's public domain (FILES_URL in the e2e build); the specs serve its files. */
export const fakeFilesOrigin = "https://files-e2e.hernehoraa.com";

/** Saved admin session, written by the setup project. */
export const adminState = "e2e/.auth/admin.json";
