import { expect, test } from "@playwright/test";
import { toQuestion } from "./start-screen";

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

test("the home page and a program's page open the proposal and report writer on their format", async ({ page }) => {
  await page.goto("/");
  const section = page.getByRole("region", { name: /Report lekhna jhyau lagyo/ });
  const csit = section.getByRole("listitem").filter({ hasText: "BSc CSIT" });
  // Scrolled to first: the section rises in with the scroll (.lp-reveal, a scroll-driven animation), and a click that
  // scrolls it into view presses where the link was before the scroll, then releases a frame later where it is now,
  // on the card beside it. A visitor can't press in the frame of a jump scroll.
  await csit.scrollIntoViewIfNeeded();
  await csit.getByRole("link", { name: "Proposal", exact: true }).click();
  await expect(page).toHaveURL(/\/tools\/project-docs$/);
  await expect(page.getByRole("group", { name: "University" }).getByRole("radio", { name: /Tribhuvan/ })).toBeChecked();
  await expect((await toQuestion(page, "Program")).getByRole("radio", { name: /BSc CSIT/ })).toBeChecked();
  await expect(
    (await toQuestion(page, "What are you writing?")).getByRole("radio", { name: /Project proposal/ }),
  ).toBeChecked();

  await page.goto("/u/pokhara-university/bca");
  await page
    .getByRole("complementary", { name: "Project proposal and report" })
    .getByRole("link", { name: "Report" })
    .click();
  await expect(page.getByRole("group", { name: "University" }).getByRole("radio", { name: /Pokhara/ })).toBeChecked();
  await expect((await toQuestion(page, "Program")).getByRole("radio", { name: /^BCA/ })).toBeChecked();
  await expect(
    (await toQuestion(page, "What are you writing?")).getByRole("radio", { name: /Final project report/ }),
  ).toBeChecked();
});

test("a shared subject link previews the subject, not the home page", async ({ page, request }) => {
  const path = "/u/pokhara-university/bca/semester-1/microprocessor";
  await page.goto(path);
  const og = (property: string) => page.locator(`meta[property="og:${property}"]`).getAttribute("content");
  expect(await og("title")).toMatch(/^Microprocessor old questions and notes · PU BCA Semester 1/);
  expect(new URL((await og("url")) ?? "").pathname).toBe(path);
  const image = new URL((await og("image")) ?? "");
  expect(image.pathname).toContain(`${path}/opengraph-image`);
  const response = await request.get(image.pathname + image.search);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/png");
});

test("the home page's search box searches the catalog", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("search").getByRole("searchbox", { name: "Search papers and notes" });
  await box.scrollIntoViewIfNeeded();
  await box.fill("microprocessor");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=microprocessor$/);
  await expect(page.getByRole("link", { name: /Microprocessor/ }).first()).toBeVisible();
});

test("the universities list filters by program, and its rows open a program or the university", async ({ page }) => {
  await page.goto("/universities?program=BCA");
  const pokhara = page.getByRole("listitem").filter({ hasText: "Pokhara University" });
  await expect(pokhara).toBeVisible();
  // Kathmandu University has no BCA, so the filter leaves it out.
  await expect(page.getByRole("listitem").filter({ hasText: "Kathmandu University" })).toHaveCount(0);
  await pokhara.getByRole("link", { name: "BCA", exact: true }).click();
  await expect(page).toHaveURL(/\/u\/pokhara-university\/bca$/);

  await page.goto("/universities?q=pokhara");
  await page.getByRole("link", { name: "Pokhara University" }).click();
  await expect(page).toHaveURL(/\/u\/pokhara-university$/);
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

test("the sitemap lists a subject exactly when its page may be indexed", async ({ page, request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const listed = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname));
  const indexable = async (path: string) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const robots = await page
      .locator('meta[name="robots"]')
      .evaluateAll((tags) => tags.map((tag) => tag.getAttribute("content") ?? ""));
    return !robots.some((content) => content.includes("noindex"));
  };

  // The seeded subject: empty in a fresh database, with papers once the upload tests publish some.
  const microprocessor = "/u/pokhara-university/bca/semester-1/microprocessor";
  expect(listed.has(microprocessor)).toBe(await indexable(microprocessor));
  // Every subject the sitemap lists has something on it.
  const subjects = [...listed].filter((path) => /^\/u\/[^/]+\/[^/]+\/[^/]+\/[^/]+$|^\/class\/[^/]+\/[^/]+$/.test(path));
  for (const path of subjects.slice(0, 5)) expect(await indexable(path), path).toBe(true);
});

test("the footer's legal links open the privacy, terms and takedown pages, each with the contact address", async ({
  page,
}) => {
  await page.goto("/papers");
  const legal = page.getByRole("navigation", { name: "Legal" });
  for (const [link, heading] of [
    ["Privacy", "Privacy"],
    ["Terms", "Terms"],
    ["Takedown requests", "Takedown requests"],
  ] as const) {
    await legal.getByRole("link", { name: link, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.getByRole("link", { name: "hello@hernehoraa.com" }).first()).toHaveAttribute(
      "href",
      /^mailto:hello@hernehoraa\.com/,
    );
    await page.goBack();
  }
});

test("the home page tells search engines who runs the site, with its logo", async ({ page, request }) => {
  await page.goto("/");
  const blocks = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent ?? "{}")));
  const organization = blocks.find((block) => block["@type"] === "Organization");
  const website = blocks.find((block) => block["@type"] === "WebSite");
  expect(organization).toMatchObject({ name: "Hernehoraa", logo: expect.stringMatching(/\/icon-512\.png$/) });
  expect(website.publisher["@id"]).toBe(organization["@id"]);
  const logo = await request.get(new URL(organization.logo).pathname);
  expect(logo.headers()["content-type"]).toBe("image/png");
});

test("the removed Overview and My semester addresses land on the home page", async ({ request }) => {
  for (const path of ["/overview", "/my-semester"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(308);
    expect(response.headers().location, path).toBe("/");
  }
});

test("the FAQ opens and closes, the first answer open from the start", async ({ page }) => {
  await page.goto("/");
  const questions = page.locator("#faq details");
  await expect(questions.first()).toHaveAttribute("open", "");
  const second = questions.nth(1);
  await expect(second).not.toHaveAttribute("open");
  await second.locator("summary").click();
  await expect(second).toHaveAttribute("open", "");
  await expect(second.locator("summary + div")).toBeVisible();
  // Closing animates first; the answer is hidden once it has.
  await second.locator("summary").click();
  await expect(second).not.toHaveAttribute("open");
});
