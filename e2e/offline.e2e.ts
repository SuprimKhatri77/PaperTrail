import { randomUUID } from "node:crypto";

import { expect, type Page, test } from "@playwright/test";
import postgres from "postgres";

import { databaseUrl, fakeStorageOrigin } from "./env";

/*
 * The service worker (public/sw.js): a paper opened once still opens with no
 * network, its PDF too; a page never opened gets the offline page, which
 * lists what was saved; back online, pages come from the network again.
 */

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
test.afterAll(() => sql.end());

// The other specs block the worker (playwright.config.ts).
test.use({ serviceWorkers: "allow" });

const pdf =
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";

const savedFiles = (page: Page) =>
  page.evaluate(async () => (await (await caches.open("hh-files-v1")).keys()).map((request) => request.url));

test("a paper opened once opens again offline, PDF included", async ({ page, context }) => {
  test.setTimeout(90_000);
  const suffix = randomUUID().slice(0, 8);
  const [subject] = await sql<{ id: string }[]>`
    insert into subjects (program_id, term, slug, name)
    select program_id, term, ${`offline-${suffix}`}, ${`Offline ${suffix}`} from subjects where slug = 'microprocessor'
    returning id`;
  const [paper] = await sql<{ id: string }[]>`
    insert into resources (subject_id, kind, slug, title, year, status, published_at)
    values (${subject.id}, 'question_paper', '2024-fall', '2024 Fall regular', 2024, 'published', now())
    returning id`;
  const key = `offline-${suffix}`;
  await sql`
    insert into resource_files (resource_id, kind, storage_key, url, name, mime_type, size_bytes)
    values (${paper.id}, 'pdf', ${key}, ${`${fakeStorageOrigin}/f/${key}`}, '2024.pdf', 'application/pdf', ${pdf.length})`;
  const paperPath = `/u/pokhara-university/bca/semester-1/offline-${suffix}/2024-fall`;

  // The stored file, for the page and for the worker (context-wide, so the
  // worker's own requests are answered too).
  await context.route(`${fakeStorageOrigin}/f/**`, (route) =>
    route.fulfill({
      body: pdf,
      headers: { "content-type": "application/pdf", "access-control-allow-origin": "*" },
    }),
  );

  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

  await page.goto(paperPath);
  await expect(page.getByRole("heading", { name: "2024 Fall regular" })).toBeVisible();
  await expect(page.locator("iframe")).toHaveAttribute("src", `/files/e2e-storage/${key}`);
  await expect.poll(() => savedFiles(page), { timeout: 15_000 }).toEqual([`${fakeStorageOrigin}/f/${key}`]);

  await context.setOffline(true);

  // The saved paper, and its PDF.
  await page.reload();
  await expect(page.getByRole("heading", { name: "2024 Fall regular" })).toBeVisible();
  const file = await page.evaluate(async (href) => {
    const response = await fetch(href);
    return { status: response.status, type: response.headers.get("content-type"), body: await response.text() };
  }, `/files/e2e-storage/${key}`);
  expect(file).toEqual({ status: 200, type: "application/pdf", body: pdf });

  // A page never opened: the offline page, at the address asked for, with the saved paper.
  await page.goto("/universities");
  await expect(page.getByRole("heading", { name: /The papers you opened are still here/ })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/universities");
  const saved = page.getByRole("link", { name: new RegExp(`Offline ${suffix} question paper 2024 Fall regular`) });
  await expect(saved).toBeVisible();
  await saved.click();
  await expect(page.getByRole("heading", { name: "2024 Fall regular" })).toBeVisible();

  // Back online: lists come from the network, not the saved copy.
  await context.setOffline(false);
  const fresh = await page.goto("/papers");
  expect(fresh?.status()).toBe(200);
  expect(fresh?.headers()["x-hh-saved-at"]).toBeUndefined();
});

test("a diagram font loaded once loads again offline", async ({ page, context }) => {
  // One the canvas asks for (copied from Excalidraw by scripts/copy-excalidraw-assets.ts at build).
  const font = "/excalidraw/fonts/Liberation/LiberationSans-Regular.woff2";
  const savedFonts = () =>
    page.evaluate(async () =>
      (await (await caches.open("hh-fonts-v1")).keys()).map((request) => new URL(request.url).pathname),
    );
  const load = (path: string) =>
    page.evaluate(async (url) => {
      const response = await fetch(url);
      return { ok: response.ok, type: response.headers.get("content-type"), bytes: (await response.blob()).size };
    }, path);

  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

  const online = await load(font);
  expect(online.ok).toBe(true);
  expect(online.bytes).toBeGreaterThan(1000);
  await expect.poll(savedFonts).toEqual([font]);

  await context.setOffline(true);
  expect(await load(font)).toEqual(online);
  await context.setOffline(false);
});
