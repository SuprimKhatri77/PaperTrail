import { randomUUID } from "node:crypto";

import { expect, type Locator, type Page, test } from "@playwright/test";
import postgres from "postgres";

import { adminState, databaseUrl, fakeStorageOrigin } from "./env";

/*
 * Ordering a subject's question papers in the admin, by dragging a row's
 * handle and with the keyboard, and the order showing on the public page.
 */

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
test.afterAll(() => sql.end());

test.use({ storageState: adminState });

/** Titles in the list, top to bottom. */
async function rowTitles(list: Locator) {
  return (await list.getByRole("listitem").locator("a").allInnerTexts()).map((title) => title.trim());
}

async function saved(list: Locator) {
  await expect(list.getByRole("status")).toHaveText("Saved");
}

/** Drags a row by its handle onto the first row's place. */
async function dragToTop(page: Page, list: Locator, index: number) {
  const rows = list.getByRole("listitem");
  const handle = rows.nth(index).getByTitle("Drag to reorder");
  await handle.scrollIntoViewIfNeeded();
  const from = (await handle.boundingBox())!;
  const top = (await rows.first().boundingBox())!;
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  const distance = y - top.y + 8;
  for (let step = 1; step <= 15; step++) {
    await page.mouse.move(x, y - (distance * step) / 15);
  }
  await page.mouse.up();
}

test("an admin reorders a subject's papers and the site follows", async ({ page }) => {
  // Its own subject (beside the upload spec's), with three published papers.
  const suffix = randomUUID().slice(0, 8);
  const [subject] = await sql<{ id: string }[]>`
    insert into subjects (program_id, term, slug, name)
    select program_id, term, ${`order-${suffix}`}, ${`Ordering ${suffix}`} from subjects where slug = 'microprocessor'
    returning id`;
  for (const year of [2024, 2023, 2022]) {
    const [paper] = await sql<{ id: string }[]>`
      insert into resources (subject_id, kind, slug, title, year, status, published_at, position)
      values (${subject.id}, 'question_paper', ${`${year}-fall`}, ${`${year} Fall regular`}, ${year}, 'published', now(), ${2024 - year})
      returning id`;
    await sql`
      insert into resource_files (resource_id, kind, storage_key, url, name, mime_type, size_bytes)
      values (${paper.id}, 'pdf', ${`order-${suffix}-${year}`}, ${`${fakeStorageOrigin}/f/order-${suffix}-${year}`},
              ${`${year}.pdf`}, 'application/pdf', 1000)`;
  }

  await page.goto(`/admin/subjects/${subject.id}#order`);
  const list = page.locator("#order section").filter({ has: page.getByRole("heading", { name: "Question papers" }) });
  const before = ["2024 Fall regular", "2023 Fall regular", "2022 Fall regular"];
  await expect.poll(() => rowTitles(list)).toEqual(before);

  // Drag the last paper to the top.
  // Retried: a drag that starts before the page has hydrated does nothing.
  const dragged = [before.at(-1)!, ...before.slice(0, -1)];
  await expect(async () => {
    await dragToTop(page, list, before.length - 1);
    expect(await rowTitles(list)).toEqual(dragged);
  }).toPass();
  await saved(list);

  // Keyboard: pick the top row up, move it down one, drop it.
  await list.getByRole("listitem").first().focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  const moved = [dragged[1], dragged[0], ...dragged.slice(2)];
  await expect.poll(() => rowTitles(list)).toEqual(moved);
  await saved(list);

  await page.reload();
  await expect.poll(() => rowTitles(list)).toEqual(moved);

  // The public page shows the published papers in that order, under year
  // headings that sit where their first paper is.
  const rows = await sql<{ slug: string; year: number }[]>`
    select slug, year from resources
    where subject_id = ${subject.id} and kind = 'question_paper' and status = 'published'
    order by position, year desc nulls last, title, id`;
  const years = [...new Set(rows.map((row) => row.year))];
  const expected = years.flatMap((year) => rows.filter((row) => row.year === year).map((row) => `r-${row.slug}`));
  const publicHref = await page.getByRole("link", { name: "View on the site" }).getAttribute("href");
  const visitor = await page.context().browser()!.newPage();
  await visitor.goto(publicHref!);
  const shown = await visitor.locator("article[data-feed-item]").evaluateAll((items) => items.map((item) => item.id));
  expect(shown.filter((id) => expected.includes(id))).toEqual(expected);
  await visitor.close();

  // Back to the default order.
  await list.getByRole("button", { name: "Default order" }).click();
  await expect(page.getByText("Back to the default order")).toBeVisible();
  await expect.poll(() => rowTitles(list)).toEqual(before);
});
