import { expect, test } from "@playwright/test";

/* The writer's product page (/proposal-report): the nav leads there, its clips have posters, and Start writing opens the writer. */

test("the nav's Tools menu opens the product page, and Start writing opens the writer", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("banner").getByRole("button", { name: "Tools" }).click();
  await page
    .getByRole("banner")
    .getByRole("link", { name: /^Proposal & report/ })
    .click();
  await expect(page).toHaveURL(/\/proposal-report$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your report, in your university’s format.");
  await expect(page.getByRole("heading", { name: "Write it, or let your AI draft it." })).toBeVisible();

  // Every clip has its poster, so a slow connection still shows the screen.
  for (const poster of await page
    .locator("video")
    .evaluateAll((videos) => videos.map((video) => video.getAttribute("poster")))) {
    expect((await page.request.get(poster!)).ok()).toBe(true);
  }

  await page
    .getByRole("link", { name: /^Start writing/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/tools\/project-docs/);
});
