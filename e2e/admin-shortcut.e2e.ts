import { expect, test } from "@playwright/test";

import { adminState } from "./env";

/*
 * G then A, on the public site, goes to the admin: only for a signed-in
 * admin. For anyone else it does nothing.
 */

test("a visitor's G then A does nothing", async ({ page }) => {
  await page.goto("/universities");
  // Retried: keys pressed before the page has hydrated go unheard.
  await expect(async () => {
    const asked = page.waitForResponse((response) => response.url().endsWith("/api/admin/me"), { timeout: 1500 });
    await page.keyboard.press("g");
    await page.keyboard.press("a");
    expect(await (await asked).json()).toEqual({ admin: false });
  }).toPass();
  await expect(page).toHaveURL(/\/universities$/);
});

test.describe("signed in as an admin", () => {
  test.use({ storageState: adminState });

  test("G then A opens the admin, which the palette doesn't list", async ({ page }) => {
    await page.goto("/universities");
    // Retried: keys pressed before the page has hydrated go unheard.
    await expect(async () => {
      const asked = page.waitForResponse((response) => response.url().endsWith("/api/admin/me"), { timeout: 1500 });
      await page.keyboard.press("g");
      await page.keyboard.press("a");
      expect(await (await asked).json()).toEqual({ admin: true });
    }).toPass();
    await expect(page).toHaveURL(/\/admin$/);

    // The palette is the public site's: the admin stays a shortcut only.
    await page.goto("/");
    await expect(async () => {
      // ⌘K toggles, so only press it while the palette is closed.
      if (!(await page.getByRole("dialog").isVisible())) await page.keyboard.press("ControlOrMeta+k");
      await expect(page.getByRole("option", { name: "Papers and notes" })).toBeVisible({ timeout: 2000 });
    }).toPass();
    await expect(page.getByRole("option", { name: /Admin panel/ })).toHaveCount(0);
  });

  test("typing g and a in a field doesn't leave the page", async ({ page }) => {
    await page.goto("/search");
    let asked = false;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/admin/me")) asked = true;
    });
    await page.getByRole("searchbox").first().pressSequentially("ga");
    // Nothing to wait for when it works, so give a wrong navigation time to start.
    await page.waitForTimeout(700);
    expect(asked).toBe(false);
    await expect(page).toHaveURL(/\/search/);
  });
});
