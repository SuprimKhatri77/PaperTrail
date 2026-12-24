import { expect, test, type Page } from "@playwright/test";

/*
 * The mobile browser bar (theme-color) takes the site's warm paper, and follows the theme the visitor picked, not
 * only the OS setting: from the first paint, after a switch, and from page to page.
 */

// Browsers use the first theme-color tag; the site sets only its own (no OS media query).
const barColour = (page: Page) =>
  page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.getAttribute("content"));

test.use({ colorScheme: "light" });

test("the browser bar follows the chosen theme", async ({ page }) => {
  await page.goto("/");
  await expect.poll(() => barColour(page)).toBe("#f5f5f0");

  const theme = page.getByRole("radiogroup", { name: "Theme" });
  await theme.getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect.poll(() => barColour(page)).toBe("#0c0c0b");

  // Chosen before: the bar is dark from the first paint, though the OS is light.
  await page.reload();
  await expect.poll(() => barColour(page)).toBe("#0c0c0b");

  // And it stays after moving to another page without a reload.
  await page.getByRole("contentinfo").getByRole("link", { name: "Universities" }).click();
  await expect(page).toHaveURL(/\/universities$/);
  await expect.poll(() => barColour(page)).toBe("#0c0c0b");
});
