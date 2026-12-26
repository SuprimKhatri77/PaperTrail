import { expect, type Page, test } from "@playwright/test";

/*
 * The catalog's navigation: everyone starts with the bar in the page's top bar (University / Program / Semester /
 * Subject, each a menu of its siblings); the sidebar tree is a choice a visitor makes, remembered on the device and
 * on <html> (data-nav) from the first paint, before React runs.
 */

const term = "/u/pokhara-university/bca/semester-1";
const subject = `${term}/microprocessor`;

test.use({ viewport: { width: 1440, height: 900 } });

const bar = (page: Page) => page.getByRole("navigation", { name: "Breadcrumb" });
const sidebar = (page: Page) => page.getByRole("complementary", { name: "Library" });

/** data-nav on <html> as the page's body starts to arrive: what the head script set, before any app code ran. */
async function recordFirstNav(page: Page) {
  await page.addInitScript(() => {
    const seen = new MutationObserver(() => {
      if (!document.body) return;
      (window as unknown as { firstNav?: string }).firstNav = document.documentElement.dataset.nav ?? "unset";
      seen.disconnect();
    });
    seen.observe(document, { childList: true, subtree: true });
  });
}
const firstNav = (page: Page) => page.evaluate(() => (window as unknown as { firstNav?: string }).firstNav);

/** The switch says which view is on only once React runs: then clicks and keys work. */
async function hydrated(page: Page) {
  await expect(
    page
      .getByRole("button", { name: /^Show navigation as a/, pressed: true })
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
}

test("the bar by default; the tree once picked, from the first paint, until the bar is picked again", async ({
  page,
}) => {
  await recordFirstNav(page);
  await page.goto(subject);
  expect(await firstNav(page)).toBe("bar");
  await expect(bar(page).getByRole("link", { name: "Pokhara University" })).toBeVisible();
  await expect(bar(page).getByRole("link", { name: "Microprocessor" })).toHaveAttribute("aria-current", "page");
  await expect(sidebar(page)).toBeHidden();

  await hydrated(page);
  await page.getByRole("button", { name: "Show navigation as a tree" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-nav", "tree");
  await expect(sidebar(page)).toBeVisible();
  // The tree's own switch shows the choice.
  await expect(sidebar(page).getByRole("button", { name: "Show navigation as a tree" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // The top bar is back to plain breadcrumbs.
  await expect(bar(page).getByRole("link", { name: "Universities" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Switch semester" })).toBeHidden();

  await page.reload();
  expect(await firstNav(page)).toBe("tree");
  await expect(sidebar(page).getByRole("link", { name: "Microprocessor" })).toHaveAttribute("aria-current", "page");

  // And to another page, without a reload.
  await sidebar(page).getByRole("link", { name: "BCA", exact: true }).click();
  await expect(page).toHaveURL(/\/u\/pokhara-university\/bca$/);
  await expect(sidebar(page)).toBeVisible();

  await hydrated(page);
  await sidebar(page).getByRole("button", { name: "Show navigation as a bar" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-nav", "bar");
  await expect(sidebar(page)).toBeHidden();
  await page.reload();
  expect(await firstNav(page)).toBe("bar");
  await expect(page.getByRole("button", { name: "Choose a semester" })).toBeVisible();
});

test("a picked tree shows before the app's code loads", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("nav", "tree"));
  // No JavaScript bundles: only the head script runs, so what shows is the server's HTML and CSS.
  await page.route(/\/_next\/static\/.+\.js(\?|$)/, (route) => route.abort());
  await page.goto(subject);
  await expect(sidebar(page)).toBeVisible();
  await expect(bar(page).getByRole("link", { name: "Universities" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Switch semester" })).toBeHidden();
});

test("the bar's menus work from the keyboard", async ({ page }) => {
  await page.goto(term);
  // By its label: an open menu hides the rest of the page from screen readers (and so from getByRole).
  const semester = page.locator('button[aria-label="Switch semester"]');
  await expect(semester).toHaveAttribute("aria-expanded", "false");

  // Open, look, and close with Escape: focus goes back to the caret.
  await hydrated(page);
  await semester.focus();
  await page.keyboard.press("Enter");
  await expect(semester).toHaveAttribute("aria-expanded", "true");
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem", { name: /Semester 1/ })).toHaveAttribute("aria-current", "page");
  await expect(menu.getByRole("menuitem")).toHaveCount(8);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(semester).toBeFocused();

  // The next step down: pick a subject by typing its name, and Enter follows it.
  const subjects = page.getByRole("button", { name: "Choose a subject" });
  await subjects.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu").getByRole("menuitem", { name: "Microprocessor" })).toBeVisible();
  await page.keyboard.type("Microprocessor");
  await expect(page.getByRole("menuitem", { name: "Microprocessor" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/microprocessor$/);
  await expect(page.getByRole("heading", { name: "Microprocessor", level: 1 })).toBeVisible();

  // From the subject, the first step's menu reaches the whole library.
  await hydrated(page);
  await page.getByRole("button", { name: "Switch university" }).click();
  await page.getByRole("menuitem", { name: /^Class 10/ }).click();
  await expect(page).toHaveURL(/\/class\/class-10$/);
  await expect(bar(page).getByRole("link", { name: "Class 10" })).toHaveAttribute("aria-current", "page");
});

test("the bar's menus open on hover, one at a time, and a click keeps one open", async ({ page }) => {
  await page.goto(subject);
  await hydrated(page);
  const expanded = (label: string) => page.locator(`button[aria-label="${label}"]`);
  const semester = expanded("Switch semester");
  const program = expanded("Switch program");

  // Resting on a step's name opens its menu; moving along the bar switches to the next step's.
  await bar(page).getByRole("link", { name: "Semester 1" }).hover();
  await expect(semester).toHaveAttribute("aria-expanded", "true");
  await bar(page).getByRole("link", { name: "BCA", exact: true }).hover();
  await expect(program).toHaveAttribute("aria-expanded", "true");
  await expect(semester).toHaveAttribute("aria-expanded", "false");

  // The pointer crosses into the menu: it stays; leaving both closes it.
  await page.getByRole("menu").getByRole("menuitem").first().hover();
  await expect(program).toHaveAttribute("aria-expanded", "true");
  await page.mouse.move(900, 700);
  await expect(program).toHaveAttribute("aria-expanded", "false");

  // A click on the caret of a hover-opened menu keeps it open after the pointer leaves; a second click closes it.
  await semester.hover();
  await expect(semester).toHaveAttribute("aria-expanded", "true");
  await semester.click();
  await page.mouse.move(900, 700);
  await page.waitForTimeout(400);
  await expect(semester).toHaveAttribute("aria-expanded", "true");
  await semester.click();
  await expect(semester).toHaveAttribute("aria-expanded", "false");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("the bar needs no drawer; the tree keeps its drawer, which closes on picking the bar", async ({ page }) => {
    await page.goto(subject);
    await hydrated(page);
    await expect(page.getByRole("button", { name: "Switch subject" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Open library" })).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

    await page.getByRole("button", { name: "Show navigation as a tree" }).click();
    const open = page.getByRole("button", { name: "Open library" });
    await open.click();
    const drawer = page.getByRole("dialog", { name: "Library" });
    await expect(drawer.getByRole("link", { name: "Microprocessor" })).toHaveAttribute("aria-current", "page");
    await drawer.getByRole("button", { name: "Show navigation as a bar" }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByRole("button", { name: "Switch subject" })).toBeVisible();
    await expect(open).toBeHidden();
  });
});

test("the bar/tree switch is there on every page, and [ flips it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/pricing");
  const nav = () => page.evaluate(() => document.documentElement.dataset.nav);
  await page.getByRole("button", { name: "Show navigation as a tree" }).filter({ visible: true }).click();
  expect(await nav()).toBe("tree");
  await page.getByRole("button", { name: "Show navigation as a bar" }).filter({ visible: true }).click();
  expect(await nav()).toBe("bar");
  // With the sidebar gone, the top bar still offers the way back.
  await page.getByRole("button", { name: "Show navigation as a tree" }).filter({ visible: true }).click();
  expect(await nav()).toBe("tree");
  await page.keyboard.press("[");
  expect(await nav()).toBe("bar");
  await page.keyboard.press("[");
  expect(await nav()).toBe("tree");
});
