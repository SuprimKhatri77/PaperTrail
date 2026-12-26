import { defineConfig, devices } from "@playwright/test";

import { admin, appAdmin, baseURL, ci, databaseUrl, fakeFilesOrigin, port } from "./e2e/env";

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
    // (uploads are faked in the browser; Next treats an empty value as unset,
    // so .env.local's R2 credentials are left out).
    // Runs from several worktrees share the local Redis, so each prefixes its
    // keys with its database's name: one run's sign-ins don't count against
    // another's rate limit.
    env: ci
      ? {}
      : {
          DATABASE_URL: databaseUrl,
          NEXT_PUBLIC_SITE_URL: baseURL,
          ADMIN_EMAILS: [admin.email, appAdmin.email].join(","),
          UPLOADTHING_TOKEN: "e2e-uploads-are-faked",
          // No R2 credentials: uploads are faked in the browser. FILES_URL
          // alone makes /stored/ links redirect to the faked files domain.
          FILES_URL: fakeFilesOrigin,
          R2_ACCOUNT_ID: "",
          R2_ACCESS_KEY_ID: "",
          R2_SECRET_ACCESS_KEY: "",
          R2_BUCKET: "",
          // No captcha: .env.local's Turnstile keys would put Cloudflare's real check in every upload spec.
          NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
          TURNSTILE_SECRET_KEY: "",
          // Nothing to Sentry: .env.local's DSN would file this build's test errors (no email server, the
          // e2e database) as production issues, and its auth token would upload this build's source maps.
          NEXT_PUBLIC_SENTRY_DSN: "",
          SENTRY_AUTH_TOKEN: "",
          REDIS_KEY_PREFIX: new URL(databaseUrl).pathname.slice(1),
          // Emails (admin sign-in codes) go to the local Mailpit, never a real inbox, whatever .env.local says.
          // 127.0.0.1, not "localhost": a production build refuses that name as "no email server set up".
          EMAIL_PROVIDER: "smtp",
          SMTP_HOST: "127.0.0.1",
          SMTP_PORT: "1026",
          SMTP_USER: "",
          SMTP_PASSWORD: "",
        },
  },
});
