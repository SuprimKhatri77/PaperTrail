import { defineConfig, devices } from "@playwright/test";

import { admin, baseURL, ci, databaseUrl, port } from "./e2e/env";

/**
 * End-to-end specs (e2e/*.e2e.ts; not *.spec.ts, which `bun test` would pick up).
 *
 *   bun run e2e   resets papertrail_e2e, builds, starts on :3020 and runs them
 *
 * In CI the database is prepared and the app built by earlier steps, so the
 * web server only starts it.
 */
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    // Locally the installed Chrome; CI installs Playwright's Chromium.
    channel: ci ? undefined : "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // The service worker would fetch files itself, past the specs' faked
    // storage; e2e/offline.e2e.ts turns it on for its own tests.
    serviceWorkers: "block",
  },
  projects: [
    { name: "setup", testMatch: "**/*.setup.ts" },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: ci ? undefined : "chrome" },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: ci
      ? `bunx next start --port ${port}`
      : `bun e2e/prepare.ts && bun run build && bunx next start --port ${port}`,
    url: baseURL,
    timeout: 5 * 60_000,
    reuseExistingServer: false,
    stdout: "pipe",
    // Locally these override .env.local: the e2e database, this port, the
    // test admin, and an UploadThing token that can't reach a real app
    // (uploads are faked in the browser; Next treats an empty value as unset).
    // Runs from several worktrees share the local Redis, so each prefixes its
    // keys with its database's name: one run's sign-ins don't count against
    // another's rate limit.
    env: ci
      ? {}
      : {
          DATABASE_URL: databaseUrl,
          NEXT_PUBLIC_SITE_URL: baseURL,
          ADMIN_EMAILS: admin.email,
          UPLOADTHING_TOKEN: "e2e-uploads-are-faked",
          REDIS_KEY_PREFIX: new URL(databaseUrl).pathname.slice(1),
        },
  },
});
