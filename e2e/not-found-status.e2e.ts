import { expect, test } from "@playwright/test";

/*
 * A catalog page for something that doesn't exist answers 404 to search engines, Googlebot included, so Search
 * Console sees a real 404 and not a "soft 404" (a 200 page that says not found). Browsers get the same page.
 */

const googlebot = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

const missing = [
  "/u/does-not-exist",
  "/u/pokhara-university/no-such-program",
  "/u/pokhara-university/bca/semester-99",
  "/u/pokhara-university/bca/semester-1/no-such-subject",
  "/u/pokhara-university/bca/semester-1/microprocessor/no-such-paper",
  "/class/class-99",
];

for (const path of missing) {
  test(`Googlebot gets a 404 for ${path}`, async ({ request }) => {
    const response = await request.get(path, { headers: { "user-agent": googlebot }, maxRedirects: 0 });
    expect(response.status()).toBe(404);
  });
}

test("an existing page still answers 200 to Googlebot, with its content", async ({ request }) => {
  const response = await request.get("/u/pokhara-university/bca/semester-1/microprocessor", {
    headers: { "user-agent": googlebot },
  });
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain("<title>");
});

test("a visitor sees the not-found page", async ({ page }) => {
  await page.goto("/u/does-not-exist");
  await expect(page.getByRole("heading", { name: /Not in the pile/i })).toBeVisible();
});
