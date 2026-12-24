import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";
import postgres from "postgres";

import { adminState, databaseUrl } from "./env";

/*
 * Reviewing a subject's drafted questions in the admin: tick several and
 * publish them at once, open one to edit and publish it, delete one.
 */

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
const suffix = randomUUID().slice(0, 8);
let subjectId = "";

test.use({ storageState: adminState });

test.beforeAll(async () => {
  const [subject] = await sql<{ id: string }[]>`
    insert into subjects (program_id, term, slug, name)
    select program_id, term, ${`questions-${suffix}`}, ${`Questions ${suffix}`} from subjects where slug = 'microprocessor'
    returning id`;
  subjectId = subject.id;
  const [paper] = await sql<{ id: string }[]>`
    insert into resources (subject_id, kind, slug, title, year, year_from, status, published_at)
    values (${subjectId}, 'question_paper', 'papers', '2023 Fall to 2025 Fall', 2025, 2023, 'published', now())
    returning id`;
  const texts = ["Explain the 8085 pin diagram.", "Write short notes on interrupts.", "Explain DMA."];
  for (const [position, text] of texts.entries()) {
    const [question] = await sql<{ id: string }[]>`
      insert into subject_questions (subject_id, kind, text, topic, marks, position)
      values (${subjectId}, 'repeated', ${text}, 'Unit 2: Architecture', 8, ${position})
      returning id`;
    for (const [year, session] of [
      [2023, "Fall"],
      [2025, "Fall"],
    ] as const) {
      await sql`
        insert into subject_question_sources (question_id, year, session, resource_id, label)
        values (${question.id}, ${year}, ${session}, ${paper.id}, '1(a)')`;
    }
  }
  await sql`
    insert into subject_questions (subject_id, kind, text, position)
    values (${subjectId}, 'practice', 'Design a memory map for 16 KB of ROM.', 0)`;
});

test.afterAll(async () => {
  // Resources don't cascade from their subject.
  await sql`delete from subject_questions where subject_id = ${subjectId}`;
  await sql`delete from resources where subject_id = ${subjectId}`;
  await sql`delete from subjects where id = ${subjectId}`;
  await sql.end();
});

test("an admin publishes several questions at once, edits one and deletes one", async ({ page }) => {
  await page.goto(`/admin/subjects/${subjectId}#questions`);
  const section = page.locator("#questions");
  await expect(section.getByRole("tab", { name: /Repeated/ })).toHaveAttribute("aria-selected", "true");
  const rows = section.locator("tbody tr");
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText("2 exams · 2023–2025");

  // Tick two and publish them together; the drafts filter then shows the one left.
  // Retried: a click before hydration does nothing.
  await expect(async () => {
    await section.getByRole("checkbox", { name: /Select: Explain the 8085/ }).check();
    await expect(section.getByRole("toolbar", { name: "Selected questions" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await section.getByRole("checkbox", { name: /Select: Write short notes/ }).check();
  await expect(section.getByText("2 selected")).toBeVisible();
  await section.getByRole("button", { name: "Publish 2" }).click();
  await expect(page.getByText("Published 2 questions")).toBeVisible();
  await expect(rows).toHaveCount(1);
  await section.getByRole("button", { name: "All", exact: true }).click();
  await expect(rows).toHaveCount(3);
  await expect(rows.getByText("Published", { exact: true })).toHaveCount(2);

  // Open the last draft, reword it and publish it.
  await section.getByRole("button", { name: "Explain DMA." }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Asked in 2 exams")).toBeVisible();
  await sheet.getByLabel("Question").fill("Explain DMA and its transfer modes.");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: "Publish" }).click();
  await expect(sheet.getByRole("button", { name: "Move to drafts" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(section.getByRole("button", { name: "Explain DMA and its transfer modes." })).toBeVisible();

  const [dma] = await sql<{ status: string; text: string }[]>`
    select status, text from subject_questions where subject_id = ${subjectId} and text like 'Explain DMA%'`;
  expect(dma).toEqual({ status: "published", text: "Explain DMA and its transfer modes." });

  // Practice: delete the one question after confirming.
  await section.getByRole("tab", { name: /Practice/ }).click();
  await section.getByRole("checkbox", { name: /Select: Design a memory map/ }).check();
  await section.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(section.getByText("No practice questions")).toBeVisible();
  const [{ count }] = await sql<{ count: number }[]>`
    select count(*)::int as count from subject_questions where subject_id = ${subjectId} and kind = 'practice'`;
  expect(count).toBe(0);
});
