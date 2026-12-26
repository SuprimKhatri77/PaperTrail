import { expect, type Page } from "@playwright/test";

import { mailpitUrl } from "./env";

/*
 * Emails the e2e build sends go to Mailpit (docker compose locally, a service in CI): admin sign-in needs the code
 * emailed after the password. Several runs can share one Mailpit, so a code is looked up by its address and time.
 */

type Summary = { ID: string; Created: string; Subject: string; To: { Address: string }[] };

/** The newest sign-in code emailed to `to` since `since` (waits for it to arrive). */
export async function emailedCode(to: string, since: Date) {
  let code: string | null = null;
  await expect
    .poll(
      async () => {
        const query = encodeURIComponent(`to:"${to}" subject:"sign-in code"`);
        const response = await fetch(`${mailpitUrl}/api/v1/search?query=${query}&limit=5`);
        if (!response.ok) return null;
        const { messages } = (await response.json()) as { messages: Summary[] };
        const fresh = messages.find((message) => new Date(message.Created).getTime() >= since.getTime() - 1000);
        code = fresh?.Subject.match(/^(\d{6}) /)?.[1] ?? null;
        return code;
      },
      { timeout: 15_000, message: `a sign-in code emailed to ${to}` },
    )
    .not.toBeNull();
  return code!;
}

/** Signs in on the admin sign-in page, then types the code from the email. */
export async function signInWithEmailCode(page: Page, email: string, password: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const since = new Date();
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.getByLabel("Code from the email").fill(await emailedCode(email, since));
}
