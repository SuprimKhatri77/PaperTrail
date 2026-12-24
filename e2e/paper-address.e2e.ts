import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";
import postgres from "postgres";

import { adminState, databaseUrl, fakeStorageOrigin } from "./env";

/*
 * Editing a paper keeps its page address; changing the address on purpose leaves the old one redirecting to the
 * new one, so shared links and search results keep working.
 */

test.use({ storageState: adminState });

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
const suffix = randomUUID().slice(0, 8);
const subjectSlug = `address-${suffix}`;
const subjectPath = `/u/pokhara-university/bca/semester-1/${subjectSlug}`;
let resourceId = "";

test.beforeAll(async () => {
  const [subject] = await sql<{ id: string }[]>`
    insert into subjects (program_id, term, slug, name)
    select program_id, term, ${subjectSlug}, ${`Address ${suffix}`} from subjects where slug = 'microprocessor'
    returning id`;
  const [resource] = await sql<{ id: string }[]>`
    insert into resources (subject_id, kind, slug, title, year, status, published_at)
    values (${subject.id}, 'question_paper', '2026', '2026 Fall', 2026, 'published', now())
    returning id`;
  resourceId = resource.id;
  await sql`
    insert into resource_files (resource_id, kind, storage_key, url, name, mime_type, size_bytes)
    values (${resource.id}, 'pdf', ${subjectSlug}, ${`${fakeStorageOrigin}/f/${subjectSlug}`}, 'paper.pdf',
            'application/pdf', 1000)`;
});

test.afterAll(async () => {
  await sql`delete from resources where subject_id = (select id from subjects where slug = ${subjectSlug})`;
  await sql`delete from subjects where slug = ${subjectSlug}`;
  await sql.end();
});

test("fixing a paper's years keeps its address; a new address redirects from the old one", async ({ page }) => {
  await page.goto(`/admin/resources/${resourceId}`);
  const address = page.getByRole("textbox", { name: "Address" });
  await expect(address).toHaveValue("2026");

  // The years change, the address doesn't.
  await page.getByRole("textbox", { name: "Exam year" }).fill("2023-2026");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  const [kept] = await sql<
    { slug: string; year_from: number }[]
  >`select slug, year_from from resources where id = ${resourceId}`;
  expect(kept).toEqual({ slug: "2026", year_from: 2023 });

  // Now on purpose: the old address sends visitors to the new one.
  await address.fill("2023-2026");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved").first()).toBeVisible();
  await expect
    .poll(async () => (await sql`select slug from resources where id = ${resourceId}`)[0].slug)
    .toBe("2023-2026");

  // The page streams, so a browser gets an instant refresh. Crawlers Next waits for (Googlebot, link previews, Bing:
  // htmlLimitedBots in next.config.ts) get a real 308.
  const streamed = await page.request.get(`${subjectPath}/2026`, { maxRedirects: 0 });
  expect(await streamed.text()).toContain(`http-equiv="refresh" content="0;url=${subjectPath}/2023-2026"`);
  const googlebot = await page.request.get(`${subjectPath}/2026`, {
    maxRedirects: 0,
    headers: { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
  });
  expect(googlebot.status()).toBe(308);
  const bot = await page.request.get(`${subjectPath}/2026`, {
    maxRedirects: 0,
    headers: { "user-agent": "facebookexternalhit/1.1" },
  });
  expect(bot.status()).toBe(308);
  expect(bot.headers().location).toContain(`${subjectPath}/2023-2026`);
  await page.goto(`${subjectPath}/2026`);
  await expect(page).toHaveURL(new RegExp(`${subjectPath}/2023-2026$`));

  // An address another paper of the subject has is refused, not suffixed.
  await sql`
    insert into resources (subject_id, kind, slug, title, year, status, published_at)
    select subject_id, 'question_paper', '2025', '2025 Fall', 2025, 'published', now() from resources where id = ${resourceId}`;
  await page.goto(`/admin/resources/${resourceId}`);
  await page.getByRole("textbox", { name: "Address" }).fill("2025");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Another paper or note in this subject has this address").first()).toBeVisible();
  expect((await sql`select slug from resources where id = ${resourceId}`)[0].slug).toBe("2023-2026");
});
