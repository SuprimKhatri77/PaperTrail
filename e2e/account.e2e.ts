import { randomUUID } from "node:crypto";

import { type Browser, expect, type Page, test } from "@playwright/test";
import postgres from "postgres";

import { admin, databaseUrl } from "./env";

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
test.afterAll(() => sql.end());

/** A fresh sign-in in its own browser context (sign-in is rate limited: once per test). */
async function signIn(browser: Browser, userAgent: string) {
  const context = await browser.newContext({ userAgent });
  const page = await context.newPage();
  await page.goto("/admin/sign-in");
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password", { exact: true }).fill(admin.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/admin$/);
  return page;
}

/** The session row behind a page's cookie ("<token>.<signature>"). */
async function sessionToken(page: Page) {
  const cookie = (await page.context().cookies()).find((c) => c.name.endsWith("session_token"));
  return decodeURIComponent(cookie!.value).split(".")[0];
}

// Better Auth only lists sessions for a sign-in under a day old; the account
// page must still load (and sign other devices out) after that.
test("the account page works for a sign-in older than a day", async ({ browser }) => {
  // Another device, signed in a week ago.
  const otherToken = randomUUID();
  await sql`
    insert into session (user_id, token, expires_at, user_agent, created_at, updated_at)
    select id, ${otherToken}, now() + interval '1 day', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/140.0',
      now() - interval '7 days', now() - interval '1 hour'
    from "user" where email = ${admin.email}`;

  const page = await signIn(browser, "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140.0 Safari/537.36");
  await sql`update session set created_at = now() - interval '2 days' where token = ${await sessionToken(page)}`;

  await page.goto("/admin/account");
  await expect(page.getByRole("heading", { name: "Account" })).toBeVisible();
  await expect(page.getByText("This device")).toBeVisible();

  const row = page.getByRole("listitem").filter({ hasText: "Firefox" });
  await row.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("Device signed out")).toBeVisible();
  await expect(row).toHaveCount(0);
  expect(await sql`select 1 from session where token = ${otherToken}`).toHaveLength(0);

  await page.context().close();
});
