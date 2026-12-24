import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";
import postgres from "postgres";

import { databaseUrl, fakeStorageOrigin } from "./env";

/*
 * A paper's own page links to its subject's Question papers, Notes and Syllabus tabs. Signed out, as a student
 * would arrive.
 */

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
const suffix = randomUUID().slice(0, 8);
const subjectSlug = `tabs-${suffix}`;

test.beforeAll(async () => {
  const [subject] = await sql<{ id: string }[]>`
    insert into subjects (program_id, term, slug, name)
    select program_id, term, ${subjectSlug}, ${`Tabs ${suffix}`} from subjects where slug = 'microprocessor'
    returning id`;
  const items = [
    { kind: "question_paper", slug: "2024-fall", title: "2024 Fall regular", year: 2024 },
    { kind: "question_paper", slug: "2023-fall", title: "2023 Fall regular", year: 2023 },
    { kind: "note", slug: "complete-notes", title: "Complete notes", year: null },
  ];
  for (const [position, item] of items.entries()) {
    const [resource] = await sql<{ id: string }[]>`
      insert into resources (subject_id, kind, slug, title, year, status, published_at, position)
      values (${subject.id}, ${item.kind}, ${item.slug}, ${item.title}, ${item.year}, 'published', now(), ${position})
      returning id`;
    await sql`
      insert into resource_files (resource_id, kind, storage_key, url, name, mime_type, size_bytes)
      values (${resource.id}, 'pdf', ${`${subjectSlug}-${item.slug}`}, ${`${fakeStorageOrigin}/f/${subjectSlug}-${item.slug}`},
              ${`${item.slug}.pdf`}, 'application/pdf', 1000)`;
  }
});

test.afterAll(async () => {
  // Resources don't cascade from their subject.
  await sql`delete from resources where subject_id = (select id from subjects where slug = ${subjectSlug})`;
  await sql`delete from subjects where slug = ${subjectSlug}`;
  await sql.end();
});

test("a paper's page links to its subject's tabs, its own kind marked", async ({ page }) => {
  const subjectPath = `/u/pokhara-university/bca/semester-1/${subjectSlug}`;
  await page.goto(`${subjectPath}/2024-fall`);

  // A title that is just its exam leads with the subject.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Tabs ${suffix} · 2024 Fall regular`);

  const tabs = page.getByRole("navigation", { name: /papers and notes/ });
  await expect(tabs.getByRole("link", { name: /Question papers\s*2/ })).toHaveAttribute("aria-current", "true");
  await expect(tabs.getByRole("link", { name: /Notes\s*1/ })).not.toHaveAttribute("aria-current");
  await expect(tabs.getByRole("link", { name: /Syllabus\s*0/ })).toBeVisible();

  await tabs.getByRole("link", { name: /Notes/ }).click();
  await expect(page).toHaveURL(new RegExp(`${subjectPath}#notes$`));
  await expect(page.getByRole("tab", { name: /Notes/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Complete notes" })).toBeVisible();
});
