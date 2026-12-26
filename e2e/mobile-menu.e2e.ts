import { expect, test } from "@playwright/test";

/*
 * The phone menu (☰ in the top bar): search, the main pages as tiles, and universities and school classes as
 * folding sections, closed at first so the menu fits about one screen.
 */

test.use({ viewport: { width: 390, height: 844 } });

test("the phone menu folds its lists, opens a program, and hands search to the palette", async ({ page }) => {
  await page.goto("/");
  const menu = page.getByRole("dialog", { name: "Menu" });
  const universities = menu.getByRole("button", { name: /^Universities/ });

  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(menu.getByRole("link", { name: "Papers and notes" })).toBeVisible();
  await expect(universities).toHaveAttribute("aria-expanded", "false");
  // Folded away, its links are out of reach (inert: no tab stops, no taps), not only out of sight. Playwright's role
  // queries don't treat inert as hidden, so the region's attribute is checked.
  const region = page.locator(`[id="${await universities.getAttribute("aria-controls")}"]`);
  await expect(region).toHaveAttribute("inert", "");

  await universities.click();
  await expect(universities).toHaveAttribute("aria-expanded", "true");
  await expect(region).not.toHaveAttribute("inert");
  await menu.getByRole("link", { name: "BCA", exact: true }).first().click();
  await expect(page).toHaveURL(/\/u\/[^/]+\/bca$/);
  await expect(menu).toBeHidden();

  await page.getByRole("button", { name: "Open menu" }).click();
  await menu.getByRole("link", { name: /Search subjects/ }).click();
  await expect(menu).toBeHidden();
  const search = page.getByPlaceholder("Search subjects, papers and notes");
  await expect(search).toBeVisible();
  await expect(search).toBeFocused();
});
