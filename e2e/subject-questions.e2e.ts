import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";
import postgres from "postgres";

import { databaseUrl, fakeStorageOrigin } from "./env";

/*
 * A subject's published questions on its public page: a Questions tab with the
 * most repeated ones (each exam linked to its paper) and practice ones, drafts
 * left out, and the tab on the paper's own page too. Signed out, as a student.
 */

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
const suffix = randomUUID().slice(0, 8);
const subjectSlug = `questions-${suffix}`;
const subjectPath = `/u/pokhara-university/bca/semester-1/${subjectSlug}`;

test.beforeAll(async () => {
  const [subject] = await sql<{ id: string }[]>`
    insert into subjects (program_id, term, slug, name)
    select program_id, term, ${subjectSlug}, ${`Questions ${suffix}`} from subjects where slug = 'microprocessor'
    returning id`;
  const [paper] = await sql<{ id: string }[]>`
    insert into resources (subject_id, kind, slug, title, year, year_from, status, published_at)
    values (${subject.id}, 'question_paper', '2023-2025', '2023 Fall to 2025 Fall', 2025, 2023, 'published', now())
    returning id`;
  await sql`
    insert into resource_files (resource_id, kind, storage_key, url, name, mime_type, size_bytes)
    values (${paper.id}, 'pdf', ${subjectSlug}, ${`${fakeStorageOrigin}/f/${subjectSlug}`}, 'papers.pdf', 'application/pdf', 1000)`;
  const questions = [
    { text: "Explain the working of a JK flip-flop.", kind: "repeated", status: "published", exams: 3 },
    { text: "Simplify the function using a K-map.", kind: "repeated", status: "published", exams: 2 },
    { text: "A draft nobody should see.", kind: "repeated", status: "draft", exams: 3 },
    { text: "Design a mod-6 counter with T flip-flops.", kind: "practice", status: "published", exams: 0 },
  ];
  const sittings = [
    [2023, "Fall"],
    [2024, "Fall"],
    [2025, "Fall (Old)"],
  ] as const;
  for (const [position, question] of questions.entries()) {
    const [row] = await sql<{ id: string }[]>`
      insert into subject_questions (subject_id, kind, text, topic, marks, status, published_at, position)
      values (${subject.id}, ${question.kind}, ${question.text}, 'Unit 4: Sequential circuits', 8, ${question.status},
              ${question.status === "published" ? new Date() : null}, ${position})
      returning id`;
    for (const [year, session] of sittings.slice(0, question.exams)) {
      await sql`insert into subject_question_sources (question_id, year, session, resource_id, label)
                values (${row.id}, ${year}, ${session}, ${paper.id}, '4(a)')`;
    }
  }
});

test.afterAll(async () => {
  await sql`delete from subject_questions where subject_id = (select id from subjects where slug = ${subjectSlug})`;
  await sql`delete from resources where subject_id = (select id from subjects where slug = ${subjectSlug})`;
  await sql`delete from subjects where slug = ${subjectSlug}`;
  await sql.end();
});

test("a subject's Questions tab lists the most repeated questions and practice ones", async ({ page }) => {
  await page.goto(`${subjectPath}#questions`);
  const tab = page.getByRole("tab", { name: /Questions\s*3/ });
  await expect(tab).toHaveAttribute("aria-selected", "true");
  const panel = page.getByRole("tabpanel", { name: /Questions/ });

  const repeated = panel.locator("#repeated li article");
  await expect(repeated).toHaveCount(2);
  // Most asked first, with every exam it was asked in.
  await expect(repeated.first()).toContainText("Explain the working of a JK flip-flop.");
  await expect(repeated.first()).toContainText("3×");
  await expect(repeated.first().getByRole("link", { name: "2025 Fall, old course · Q4(a)" })).toBeVisible();
  await expect(panel).not.toContainText("A draft nobody should see.");
  await expect(panel.locator("#practice")).toContainText("Design a mod-6 counter with T flip-flops.");
  // A phone opens the page at its own width: four tabs fit, the papers tab shortened.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  await expect(page.getByRole("tab", { name: /^Papers\s*1/ })).toBeVisible();
  await expect(page.getByRole("tab", { name: /Questions\s*3/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: /Most repeated/ })).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 900 });
  // An exam links to the paper it is printed in, whose page has the Questions tab too.
  await repeated
    .first()
    .getByRole("link", { name: /2023 Fall/ })
    .click();
  await expect(page).toHaveURL(new RegExp(`${subjectPath}/2023-2025$`));
  // The paper's page lists its repeated questions as text, with their number in it and the exams that asked them.
  const asked = page.getByRole("region", { name: /Asked again from this paper/ });
  await expect(asked.getByRole("listitem").filter({ hasText: "Q4(a)" })).toHaveCount(2);
  await expect(asked).toContainText("Explain the working of a JK flip-flop.");
  await expect(asked).not.toContainText("A draft nobody should see.");
  await expect(asked.getByRole("link", { name: "All of the subject’s most repeated questions" })).toHaveAttribute(
    "href",
    `${subjectPath}/questions`,
  );
  const tabs = page.getByRole("navigation", { name: /papers and notes/ });
  await tabs.getByRole("link", { name: /Questions\s*3/ }).click();
  await expect(page).toHaveURL(new RegExp(`${subjectPath}#questions$`));
  await expect(page.getByRole("tab", { name: /Questions/ })).toHaveAttribute("aria-selected", "true");
});

test("the questions have a page of their own, for search engines to read and cite", async ({ page, request }) => {
  await page.goto(`${subjectPath}#questions`);
  await page.getByRole("link", { name: "The questions on a page of their own" }).click();
  await expect(page).toHaveURL(new RegExp(`${subjectPath}/questions$`));
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText(`Questions ${suffix}: most repeated questions`);
  // The page navigated to (the one it came from can linger a moment as it goes).
  const main = page.locator("main").filter({ has: heading });
  await expect(main).toContainText("asked in two or more exams between 2023 and 2025");
  await expect(page).toHaveTitle(
    new RegExp(`^Questions ${suffix} most repeated questions 2023–2025 · .*BCA Semester 1`),
  );
  const repeated = main.locator("#repeated li article");
  await expect(repeated).toHaveCount(2);
  await expect(repeated.first().getByRole("link", { name: "2023 Fall · Q4(a)" })).toBeVisible();
  await expect(main.locator("#practice")).toContainText("Design a mod-6 counter with T flip-flops.");
  await expect(main).not.toContainText("A draft nobody should see.");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${subjectPath}/questions$`));

  // The repeated questions as an ItemList, most asked first, each naming the exams it was asked in.
  const lists = await page.locator('script[type="application/ld+json"]').allTextContents();
  const list = lists.map((text) => JSON.parse(text)).find((data) => data["@type"] === "ItemList");
  expect(list.numberOfItems).toBe(2);
  expect(list.itemListElement[0].item).toMatchObject({
    "@type": "Question",
    name: "Explain the working of a JK flip-flop.",
    description: expect.stringContaining("Asked in 3 exams: 2023 Fall, 2024 Fall, 2025 Fall, old course"),
  });

  // A subject without questions has no such page: a real 404 to search engines (the sitemap lists only those with
  // some: sitemap-urls.test.ts).
  const none = await request.get("/u/pokhara-university/bca/semester-1/microprocessor/questions", {
    headers: { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
  });
  expect(none.status()).toBe(404);
});

test("a subject without published questions has no Questions tab", async ({ page }) => {
  await page.goto("/u/pokhara-university/bca/semester-1/microprocessor");
  await expect(page.getByRole("tab", { name: /Question papers/ })).toBeVisible();
  await expect(page.getByRole("tab", { name: /^Questions/ })).toHaveCount(0);
});
