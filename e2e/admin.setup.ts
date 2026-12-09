import { expect, test as setup } from "@playwright/test";

import { admin, adminState } from "./env";

setup("sign in as the admin", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/sign-in/);

  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password", { exact: true }).fill(admin.password);
  await page.getByRole("button", { name: /sign in/i }).click();

  await expect(page).toHaveURL(/\/admin$/);
  await page.context().storageState({ path: adminState });
});
