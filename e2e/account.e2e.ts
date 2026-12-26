import { createHmac, randomUUID } from "node:crypto";

import { type Browser, expect, type Page, test } from "@playwright/test";
import postgres from "postgres";

import { admin, adminState, appAdmin, databaseUrl } from "./env";
import { signInWithEmailCode } from "./mail";

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
test.afterAll(() => sql.end());

/** A fresh sign-in in its own browser context (sign-in is rate limited: once per test). */
async function signIn(browser: Browser, userAgent: string) {
  const context = await browser.newContext({ userAgent });
  const page = await context.newPage();
  await page.goto("/admin/sign-in");
  await signInWithEmailCode(page, admin.email, admin.password);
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

// The account page asks to sign other devices out on a password change, but the flag comes from the browser: the
// server forces it, so a request that leaves it off still ends them. A user of its own, so the admin's sessions (which
// the other specs share) stay signed in. Not an admin email, and without two-step sign-in, so the API signs it in
// with the password alone (two-step has a spec of its own).
test("changing the password signs other devices out, whatever the request asks", async ({ playwright, baseURL }) => {
  const { hashPassword } = await import("better-auth/crypto");
  const email = `password-${randomUUID()}@example.test`;
  const password = "old-password-1234";
  const [user] = await sql<{ id: string }[]>`
    insert into "user" (name, email, email_verified, two_factor_enabled)
    values ('Password test', ${email}, true, false) returning id`;
  try {
    await sql`
      insert into account (user_id, account_id, provider_id, password)
      values (${user.id}, ${user.id}, 'credential', ${await hashPassword(password)})`;
    const otherToken = randomUUID();
    await sql`insert into session (user_id, token, expires_at) values (${user.id}, ${otherToken}, now() + interval '1 day')`;

    const api = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL! } });
    expect((await api.post("/api/auth/sign-in/email", { data: { email, password } })).ok()).toBe(true);
    const changed = await api.post("/api/auth/change-password", {
      data: { currentPassword: password, newPassword: "new-password-5678", revokeOtherSessions: false },
    });
    expect(changed.ok()).toBe(true);
    expect(await sql`select 1 from session where token = ${otherToken}`).toHaveLength(0);
    await api.dispose();
  } finally {
    await sql`delete from "user" where id = ${user.id}`;
  }
});

/** The 6-digit code an authenticator app shows now for an otpauth:// setup key (RFC 6238: SHA-1, 30 s). */
function appCode(setupKey: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of setupKey.replace(/[\s=]/g, "").toUpperCase())
    bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hash = createHmac("sha1", key).update(counter).digest();
  const at = hash[hash.length - 1] & 0xf;
  return String((hash.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

// An admin of its own (the shared one keeps signing in by email): set up an app, sign in again with a backup code
// (the app is offered first), and remove the app with the password.
test("an authenticator app: set up, a backup code signs in, and it can be removed", async ({ browser }) => {
  const { hashPassword } = await import("better-auth/crypto");
  const password = "app-password-1234";
  const [user] = await sql<{ id: string }[]>`
    insert into "user" (name, email, email_verified) values ('App test', ${appAdmin.email}, true) returning id`;
  try {
    await sql`
      insert into account (user_id, account_id, provider_id, password)
      values (${user.id}, ${user.id}, 'credential', ${await hashPassword(password)})`;

    const first = await (await browser.newContext()).newPage();
    await first.goto("/admin/sign-in");
    await signInWithEmailCode(first, appAdmin.email, password);
    await expect(first).toHaveURL(/\/admin$/);

    await first.goto("/admin/account");
    await first.getByRole("button", { name: "Set up an authenticator app" }).click();
    await first.getByRole("textbox", { name: "Password", exact: true }).fill(password);
    await first.getByRole("button", { name: "Continue" }).click();
    await expect(first.getByAltText("QR code for your authenticator app")).toBeVisible();
    const setupKey = await first.locator("code").first().innerText();
    await first.getByLabel("Code from the app").fill(appCode(setupKey));
    const listed = first.getByRole("list", { name: "Backup codes" }).getByRole("listitem");
    await expect(listed).toHaveCount(10);
    const codes = await listed.allInnerTexts();
    await first.getByRole("button", { name: "I've saved them" }).click();
    await expect(first.getByText(/^Set up\./)).toBeVisible();
    await first.context().close();

    const second = await (await browser.newContext()).newPage();
    await second.goto("/admin/sign-in");
    await second.getByLabel("Email").fill(appAdmin.email);
    await second.getByRole("textbox", { name: "Password", exact: true }).fill(password);
    await second.getByRole("button", { name: /sign in/i }).click();
    await expect(second.getByRole("heading", { name: "Open your authenticator app" })).toBeVisible();
    await second.getByRole("button", { name: "Use a backup code" }).click();
    await second.getByLabel("Backup code").fill(codes[0]);
    await second.getByRole("button", { name: "Continue" }).click();
    await expect(second).toHaveURL(/\/admin$/);

    await second.goto("/admin/account");
    await second.getByRole("button", { name: "Remove the app" }).click();
    await second.getByRole("textbox", { name: "Password", exact: true }).fill("not-the-password");
    await second.getByRole("button", { name: "Remove the app" }).click();
    await expect(second.getByText("Your password is not correct.")).toBeVisible();
    await second.getByRole("textbox", { name: "Password", exact: true }).fill(password);
    await second.getByRole("button", { name: "Remove the app" }).click();
    await expect(second.getByText(/^Not set up\./)).toBeVisible();
    expect(await sql`select 1 from two_factor where user_id = ${user.id}`).toHaveLength(0);
    // Still on: the app is gone, the emailed code stays.
    expect(await sql`select 1 from "user" where id = ${user.id} and two_factor_enabled`).toHaveLength(1);
    await second.context().close();
  } finally {
    await sql`delete from "user" where id = ${user.id}`;
  }
});

// Better Auth's own "turn two-step off" is refused, even with the right password.
test("two-step sign-in can't be turned off", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: adminState });
  const response = await context.request.post("/api/auth/two-factor/disable", {
    data: { password: admin.password },
    headers: { Origin: baseURL! },
  });
  expect(response.status()).toBe(403);
  await context.close();
});
