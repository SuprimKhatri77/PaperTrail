import { expect, test } from "@playwright/test";

// Signed out, as a student would arrive.

test("browse from the home page to a subject", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("link", { name: /Pokhara University/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/u\/pokhara-university$/);
  await page
    .getByRole("link", { name: /BCA|Bachelor of Computer Application/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/u\/pokhara-university\/bca/);
  await page
    .getByRole("link", { name: /Microprocessor/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/microprocessor$/);
  await expect(page.getByRole("heading", { name: /Microprocessor/ })).toBeVisible();
});

test("search finds a subject", async ({ page }) => {
  await page.goto("/search?q=microprocessor");
  await expect(page.getByRole("link", { name: /Microprocessor/ }).first()).toBeVisible();
});

test("admin pages need a signed-in admin", async ({ page }) => {
  await page.goto("/admin/resources");
  await expect(page).toHaveURL(/\/admin\/sign-in\?next=%2Fadmin%2Fresources/);

  await page.getByLabel("Email").fill("someone@example.com");
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/sign-in/);
});
