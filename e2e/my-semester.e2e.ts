import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";
import postgres from "postgres";

import { databaseUrl } from "./env";

/*
 * My semester: pick a program and semester once, see its subjects with their newest paper; the pick and the
 * papers opened last stay on the device. /overview, its old address, redirects here.
 */

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
const suffix = randomUUID().slice(0, 8);
const subjectSlug = `mysem-${suffix}`;

test.beforeAll(async () => {
  const [subject] = await sql<{ id: string }[]>`
    insert into subjects (program_id, term, slug, name, code)
    select program_id, term, ${subjectSlug}, ${`Semester Maths ${suffix}`}, 'MTH 101' from subjects where slug = 'microprocessor'
    returning id`;
  for (const [index, year] of [2023, 2024].entries()) {
    await sql`
      insert into resources (subject_id, kind, slug, title, year, status, published_at, position)
      values (${subject.id}, 'question_paper', ${`${year}-fall`}, ${`${year} Fall`}, ${year}, 'published', now(), ${index})`;
  }
});

test.afterAll(async () => {
  await sql`delete from resources where subject_id = (select id from subjects where slug = ${subjectSlug})`;
  await sql`delete from subjects where slug = ${subjectSlug}`;
  await sql.end();
});

test("pick a semester once; its subjects and the papers opened last stay on the device", async ({ page }) => {
  // A panel by its heading.
  const panel = (name: string) =>
    page.locator("section").filter({ has: page.getByRole("heading", { name, exact: true }) });
  await page.goto("/my-semester");
  const picker = panel("Pick your semester");
  await picker.getByRole("combobox", { name: "Where" }).click();
  await page.getByRole("option", { name: "Pokhara University" }).click();
  await picker.getByRole("combobox", { name: "Program" }).click();
  await page.getByRole("option", { name: "BCA" }).click();
  await picker.getByRole("combobox", { name: "Semester" }).click();
  await page.getByRole("option", { name: "Semester 1", exact: true }).click();
  await picker.getByRole("button", { name: "Show my subjects" }).click();

  const semester = panel("PU BCA Semester 1");
  const row = semester.getByRole("row").filter({ hasText: `Semester Maths ${suffix}` });
  await expect(row).toContainText("MTH 101");
  // The newest paper by exam year, one tap away.
  await expect(row.getByRole("link", { name: "2024 Fall" })).toHaveAttribute(
    "href",
    `/u/pokhara-university/bca/semester-1/${subjectSlug}/2024-fall`,
  );

  // Remembered after a reload; nothing to continue reading yet.
  await page.reload();
  await expect(panel("PU BCA Semester 1")).toBeVisible();
  await expect(panel("Continue reading")).toHaveCount(0);

  // A paper opened from it shows up under Continue reading.
  await row.getByRole("link", { name: "2024 Fall" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Semester Maths ${suffix} · 2024 Fall`);
  await page.goto("/my-semester");
  const recent = panel("Continue reading");
  await expect(recent.getByRole("link", { name: new RegExp(`Semester Maths ${suffix} · 2024 Fall`) })).toBeVisible();
  await expect(recent).toContainText("PU BCA Semester 1");

  // Change goes back to the picker, filled in; Clear empties Continue reading.
  await page.getByRole("button", { name: "Change" }).click();
  await expect(page.getByRole("combobox", { name: "Semester" })).toContainText("Semester 1");
  await page.getByRole("button", { name: "Cancel" }).click();
  await recent.getByRole("button", { name: "Clear" }).click();
  await expect(panel("Continue reading")).toHaveCount(0);
});

test("the old Overview address redirects to My semester", async ({ request }) => {
  const response = await request.get("/overview", { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers().location).toBe("/my-semester");
});
