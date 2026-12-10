import { expect, test } from "@playwright/test";

import { adminState } from "./env";

/*
 * G then A, on the public site, goes to the admin: only for a signed-in
 * admin. For anyone else it does nothing.
 */

test("a visitor's G then A does nothing", async ({ page }) => {
  await page.goto("/universities");
  const asked = page.waitForResponse((response) => response.url().endsWith("/api/admin/me"));
  await page.keyboard.press("g");
  await page.keyboard.press("a");
  expect(await (await asked).json()).toEqual({ admin: false });
  await expect(page).toHaveURL(/\/universities$/);
});

test.describe("signed in as an admin", () => {
  test.use({ storageState: adminState });

  test("G then A opens the admin, and the palette offers it", async ({ page }) => {
    await page.goto("/universities");
    await page.keyboard.press("g");
    await page.keyboard.press("a");
    await expect(page).toHaveURL(/\/admin$/);

    await page.goto("/");
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByRole("option", { name: /Admin panel/ }).click();
    await expect(page).toHaveURL(/\/admin$/);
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
