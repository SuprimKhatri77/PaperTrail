import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";
import postgres from "postgres";

import { adminState, databaseUrl, fakeStorageOrigin } from "./env";

/*
 * Changing a subject's URL name on purpose leaves its old address, and its papers' addresses under it, redirecting
 * to the new ones, so shared links and search results keep working.
 */

test.use({ storageState: adminState });

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
const suffix = randomUUID().slice(0, 8);
const oldSlug = `subject-old-${suffix}`;
const newSlug = `subject-new-${suffix}`;
const termPath = "/u/pokhara-university/bca/semester-1";
let subjectId = "";

test.beforeAll(async () => {
  const [subject] = await sql<{ id: string }[]>`
    insert into subjects (program_id, term, slug, name)
    select program_id, term, ${oldSlug}, ${`Subject address ${suffix}`} from subjects where slug = 'microprocessor'
    returning id`;
  subjectId = subject.id;
  const [resource] = await sql<{ id: string }[]>`
    insert into resources (subject_id, kind, slug, title, year, status, published_at)
    values (${subject.id}, 'question_paper', '2026', '2026 Fall', 2026, 'published', now())
    returning id`;
  await sql`
    insert into resource_files (resource_id, kind, storage_key, url, name, mime_type, size_bytes)
    values (${resource.id}, 'pdf', ${oldSlug}, ${`${fakeStorageOrigin}/f/${oldSlug}`}, 'paper.pdf',
            'application/pdf', 1000)`;
});

test.afterAll(async () => {
  // The subject's redirects go with it.
  await sql`delete from resources where subject_id = ${subjectId}`;
  await sql`delete from subjects where id = ${subjectId}`;
  await sql.end();
});

test("a subject's new URL name redirects from the old one, papers included", async ({ page }) => {
  await page.goto(`/admin/subjects/${subjectId}`);
  const urlName = page.getByRole("textbox", { name: "URL name" });
  await expect(urlName).toHaveValue(oldSlug);
  await urlName.fill(newSlug);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved").first()).toBeVisible();
  await expect.poll(async () => (await sql`select slug from subjects where id = ${subjectId}`)[0].slug).toBe(newSlug);

  // Crawlers get a real 308 (htmlLimitedBots in next.config.ts); browsers an instant refresh to the same place.
  const googlebot = { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" };
  const subject = await page.request.get(`${termPath}/${oldSlug}`, { maxRedirects: 0, headers: googlebot });
  expect(subject.status()).toBe(308);
  expect(subject.headers().location).toContain(`${termPath}/${newSlug}`);
  await page.goto(`${termPath}/${oldSlug}`);
  await expect(page).toHaveURL(new RegExp(`${termPath}/${newSlug}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Subject address ${suffix}`);

  const paper = await page.request.get(`${termPath}/${oldSlug}/2026`, { maxRedirects: 0, headers: googlebot });
  expect(paper.status()).toBe(308);
  expect(paper.headers().location).toContain(`${termPath}/${newSlug}/2026`);
  await page.goto(`${termPath}/${oldSlug}/2026`);
  await expect(page).toHaveURL(new RegExp(`${termPath}/${newSlug}/2026$`));

  // An address no subject ever had is still a 404.
  const unknown = await page.request.get(`${termPath}/never-${suffix}`, { maxRedirects: 0, headers: googlebot });
  expect(unknown.status()).toBe(404);
});
