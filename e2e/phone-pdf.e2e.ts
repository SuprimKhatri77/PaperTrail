import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";
import postgres from "postgres";

import { databaseUrl, fakeStorageOrigin } from "./env";

/*
 * A paper's PDF is fetched only on wide screens: phones get a card with an
 * Open PDF button, and a hidden iframe would still download the whole file.
 */

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
test.afterAll(() => sql.end());

const pdf =
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";

async function seedPaper() {
  const suffix = randomUUID().slice(0, 8);
  const [subject] = await sql<{ id: string }[]>`
    insert into subjects (program_id, term, slug, name)
    select program_id, term, ${`phonepdf-${suffix}`}, ${`Phone PDF ${suffix}`} from subjects where slug = 'microprocessor'
    returning id`;
  const [paper] = await sql<{ id: string }[]>`
    insert into resources (subject_id, kind, slug, title, year, status, published_at)
    values (${subject.id}, 'question_paper', '2024-fall', '2024 Fall regular', 2024, 'published', now())
    returning id`;
  const key = `phonepdf-${suffix}`;
  await sql`
    insert into resource_files (resource_id, kind, storage_key, url, name, mime_type, size_bytes)
    values (${paper.id}, 'pdf', ${key}, ${`${fakeStorageOrigin}/f/${key}`}, '2024.pdf', 'application/pdf', ${pdf.length})`;
  return { key, path: `/u/pokhara-university/bca/semester-1/phonepdf-${suffix}/2024-fall` };
}

test("a phone never requests the PDF; a desktop does", async ({ page, context }) => {
  const { key, path } = await seedPaper();
  await context.route(`${fakeStorageOrigin}/f/**`, (route) =>
    route.fulfill({
      body: pdf,
      headers: { "content-type": "application/pdf", "access-control-allow-origin": "*" },
    }),
  );
  const requested: string[] = [];
  page.on("request", (request) => {
    // The PDF's own address (the page path contains the key too).
    if (
      request.url().includes(`/files/e2e-storage/${key}`) ||
      request.url().startsWith(`${fakeStorageOrigin}/f/${key}`)
    )
      requested.push(request.url());
  });

  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(path);
  await expect(page.getByRole("link", { name: "Open PDF" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(requested).toEqual([]);

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator("iframe")).toHaveAttribute("src", `/files/e2e-storage/${key}`);
  await expect.poll(() => requested.length).toBeGreaterThan(0);

  // A desktop load gets the iframe from the start.
  requested.length = 0;
  await page.goto(path);
  await expect(page.locator("iframe")).toBeVisible();
  await expect.poll(() => requested.length).toBeGreaterThan(0);
});
