import { expect, test } from "@playwright/test";

import { adminState } from "./env";

test.use({ storageState: adminState });

// Next keeps visited pages mounted but hidden, so two forms can be in the
// document at once. Their field ids must not clash, or a label would point at
// the hidden page's input.
test("form labels point at this page's inputs after navigating", async ({ page }) => {
  // Client-side navigation: the class page (with its edit form) stays mounted.
  await page.goto("/admin/classes");
  await page.getByRole("link", { name: "Class 12" }).click();
  await page.getByRole("link", { name: "Add subject" }).first().click();
  await expect(page).toHaveURL(/\/subjects\/new$/);
  await expect(page.getByLabel("Name", { exact: true }).filter({ visible: true })).toBeVisible();

  const duplicates = await page.evaluate(() => {
    const seen = new Map<string, number>();
    for (const element of document.querySelectorAll("input[id], textarea[id], select[id]")) {
      seen.set(element.id, (seen.get(element.id) ?? 0) + 1);
    }
    return [...seen].filter(([, count]) => count > 1).map(([id]) => id);
  });
  expect(duplicates).toEqual([]);

  // Every visible label leads to a visible input (a click on it focuses that input).
  const misdirected = await page.evaluate(() =>
    [...document.querySelectorAll("label[for]")]
      .filter((label) => label.checkVisibility())
      .filter((label) => !document.getElementById((label as HTMLLabelElement).htmlFor)?.checkVisibility())
      .map((label) => label.textContent),
  );
  expect(misdirected).toEqual([]);
});

// Toasts are mounted by the admin layout only (public pages don't load them).
test("saving shows a toast in the admin", async ({ page }) => {
  await page.goto("/admin/account");
  const name = page.getByLabel("Name", { exact: true });
  await name.fill("E2E Admin");
  await page.getByRole("button", { name: /save/i }).first().click();
  await expect(page.getByText("Name updated")).toBeVisible();
});
