import { expect, test } from "@playwright/test";

/*
 * A university or class with no published papers yet stays listed (students can still send papers for it), but
 * says so, and its page's right rail explains instead of standing blank. No spec publishes a Class 8 paper.
 */

test.use({ viewport: { width: 1440, height: 900 } });

test("an empty class says 'No papers yet' in the list, the menu and its own rail", async ({ page }) => {
  await page.goto("/classes");
  await expect(page.getByRole("row", { name: /Class 8/ })).toContainText("No papers yet");

  await page.getByRole("button", { name: "School" }).hover();
  await expect(page.getByRole("link", { name: /Class 8\s*No papers yet/ })).toBeVisible();

  // In the sidebar tree (once picked over the catalog bar) it keeps its name, dimmed and described.
  await page.evaluate(() => localStorage.setItem("nav", "tree"));
  await page.reload();
  await expect(
    page.getByRole("navigation", { name: "Library" }).getByRole("link", { name: "Class 8", exact: true }),
  ).toHaveAttribute("aria-description", "No papers yet");

  // And in the catalog bar's menu of the library.
  await page.evaluate(() => localStorage.removeItem("nav"));
  await page.goto("/class/class-8");
  await expect(page.getByRole("button", { name: "Show navigation as a bar", pressed: true })).toBeVisible();
  await page.getByRole("button", { name: "Switch class" }).click();
  await expect(page.getByRole("menuitem", { name: /Class 8\s*No papers yet/ })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");

  const rail = page.getByRole("complementary", { name: "Related" });
  await expect(rail.getByRole("heading", { name: "No papers yet" })).toBeVisible();
  await expect(rail).toContainText("Papers and notes in Class 8 show up here");
});
