import { expect, test as setup } from "@playwright/test";

import { admin, adminState } from "./env";
import { signInWithEmailCode } from "./mail";

setup("sign in as the admin", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/sign-in/);

  // Two-step sign-in: the password, then the code emailed to the admin.
  await signInWithEmailCode(page, admin.email, admin.password);

  await expect(page).toHaveURL(/\/admin$/);
  await page.context().storageState({ path: adminState });
});
