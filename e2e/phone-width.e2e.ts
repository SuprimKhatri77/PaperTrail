import { randomUUID } from "node:crypto";

import { expect, type Page, test } from "@playwright/test";
import postgres from "postgres";

import { adminState, databaseUrl } from "./env";

/*
 * On a phone no page is wider than the screen: a wide table scrolls inside
 * its own box, and the rest wraps. Long names (as real subjects have) are
 * what pushed pages wide before, so the specs add some.
 */

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
test.afterAll(() => sql.end());

test.use({ storageState: adminState, viewport: { width: 375, height: 812 } });

const fitsScreen = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("every admin page, and the main public ones, fit a phone's screen", async ({ page }) => {
  test.setTimeout(120_000);
  const suffix = randomUUID().slice(0, 8);
  const [subject] = await sql<{ id: string; program_id: string }[]>`
    insert into subjects (program_id, term, slug, name, code)
    select program_id, term, ${`phone-${suffix}`}, ${`Mathematical Foundation and Computer Network ${suffix}`}, 'MTH 330'
    from subjects where slug = 'microprocessor'
    returning id, program_id`;
  // Recently changed on the dashboard is the table that once set its width.
  const [resource] = await sql<{ id: string }[]>`
    insert into resources (subject_id, kind, slug, title, year, year_from, status, published_at)
    values (${subject.id}, 'question_paper', 'exam-paper-from-2023-2026', 'Exam Paper from 2023-2026', 2026, 2023, 'published', now())
    returning id`;
  const [university] = await sql<{ id: string }[]>`select id from universities where slug = 'pokhara-university'`;
  const [schoolClass] = await sql<{ id: string }[]>`select id from school_classes where slug = 'class-10'`;

  const pages = [
    "/admin",
    "/admin/account",
    "/admin/universities",
    `/admin/universities/${university.id}`,
    `/admin/universities/${university.id}/programs/new`,
    "/admin/universities/new",
    "/admin/programs",
    `/admin/programs/${subject.program_id}`,
    `/admin/programs/${subject.program_id}/subjects/new`,
    "/admin/classes",
    `/admin/classes/${schoolClass.id}`,
    `/admin/classes/${schoolClass.id}/subjects/new`,
    "/admin/classes/new",
    "/admin/subjects",
    `/admin/subjects/${subject.id}`,
    "/admin/resources",
    `/admin/resources/${resource.id}`,
    "/admin/resources/new",
    "/admin/resources/bulk",
    "/",
    "/my-semester",
    "/papers",
    "/search?q=micro",
    "/universities",
    "/u/pokhara-university",
    "/u/pokhara-university/bca",
    "/u/pokhara-university/bca/semester-1",
    "/u/pokhara-university/bca/semester-1/microprocessor",
    "/classes",
    "/class/class-10",
    "/tools/project-docs",
  ];
  const wide: string[] = [];
  for (const path of pages) {
    await page.goto(path);
    await page.getByRole("heading", { level: 1 }).first().waitFor({ state: "attached" });
    // Measured once loaded: the skeletons are aria-busy.
    await expect(page.locator(`[aria-busy="true"]`)).toHaveCount(0);
    const extra = await fitsScreen(page);
    if (extra > 0) wide.push(`${path} (+${extra}px)`);
  }
  expect(wide).toEqual([]);

  // The key numbers wrap two a row instead of running off the edge.
  for (const path of ["/admin", "/u/pokhara-university/bca"]) {
    await page.goto(path);
    await expect(page.locator(`[aria-busy="true"]`)).toHaveCount(0);
    const tiles = page.locator("dl[tabindex] > div");
    await expect(tiles.first()).toBeVisible();
    for (const tile of await tiles.all()) await expect(tile).toBeInViewport({ ratio: 1 });
  }
});
