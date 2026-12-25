import { randomUUID } from "node:crypto";

import { type Browser, expect, test } from "@playwright/test";
import postgres from "postgres";

import { adminState, databaseUrl } from "./env";

/*
 * "Request this paper": a student asks for a missing year on a subject
 * page, the admin sees it among the most wanted, and once a paper for that
 * year is published the request is gone, from the admin and from the
 * (cached) subject page. A subject with no papers asks for "any year"
 * instead of guessing years, and goes the same way once a paper arrives.
 *
 * Each visitor has an IP of its own (x-real-ip), so Redis counts it alone.
 */

const sql = postgres(databaseUrl, { max: 2, onnotice: () => {} });
test.afterAll(() => sql.end());

const lastYear = new Date().getFullYear() - 1;

/** A new subject beside Microprocessor, with no papers. */
async function newSubject(prefix: string) {
  const suffix = randomUUID().slice(0, 8);
  const name = `${prefix} ${suffix}`;
  const [subject] = await sql<{ id: string; href: string }[]>`
    insert into subjects (program_id, term, slug, name)
    select program_id, term, ${`${prefix.toLowerCase()}-${suffix}`}, ${name} from subjects where slug = 'microprocessor' limit 1
    returning id, (
      select '/u/' || u.slug || '/' || p.slug || '/' || case p.term_system when 'annual' then 'year' else 'semester' end
        || '-' || subjects.term || '/' || subjects.slug
      from programs p join universities u on u.id = p.university_id where p.id = subjects.program_id
    ) as href`;
  return { ...subject, name };
}

/** A subject with one published paper, three years back. */
async function subjectWithAGap() {
  const subject = await newSubject("Gappy");
  await sql`
    insert into resources (subject_id, kind, slug, title, year, status, published_at)
    values (${subject.id}, 'question_paper', ${`${lastYear - 2}-fall`}, ${`${lastYear - 2} Fall`}, ${lastYear - 2}, 'published', now())`;
  return subject;
}

async function visitor(
  browser: Browser,
  ip = `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250) + 1).join(".")}`,
) {
  const context = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": ip } });
  return { page: await context.newPage(), ip };
}

async function requestCount(subjectId: string, year: number) {
  const [row] = await sql<
    { count: number }[]
  >`select count from paper_requests where subject_id = ${subjectId} and year = ${year}`;
  return row?.count ?? 0;
}

async function anyYearCount(subjectId: string) {
  const [row] = await sql<
    { count: number }[]
  >`select count from subject_paper_requests where subject_id = ${subjectId}`;
  return row?.count ?? 0;
}

test("a student requests a missing year; it's gone once a paper for it is published", async ({ browser }) => {
  const subject = await subjectWithAGap();
  const { page: student, ip } = await visitor(browser);
  await student.goto(subject.href);

  // The two years after the paper are missing, newest first.
  const missing = student.locator("#missing-years");
  await expect(missing.locator("[data-missing-year]")).toHaveText([
    new RegExp(`^${lastYear}`),
    new RegExp(`^${lastYear - 1}`),
  ]);
  await missing.getByRole("button", { name: `Request the ${lastYear} paper` }).click();
  await expect(missing.locator(`[data-missing-year="${lastYear}"]`)).toContainText("Requested.");
  await expect.poll(() => requestCount(subject.id, lastYear)).toBe(1);

  // This browser remembers, after a reload.
  await student.reload();
  await expect(missing.locator(`[data-missing-year="${lastYear}"]`)).toContainText("Requested.");

  // The same visitor elsewhere still counts once; someone else counts too.
  const { page: sameVisitor } = await visitor(browser, ip);
  await sameVisitor.goto(subject.href);
  await sameVisitor.getByRole("button", { name: `Request the ${lastYear} paper` }).click();
  await expect(sameVisitor.locator(`[data-missing-year="${lastYear}"]`)).toContainText("Requested.");
  const { page: someoneElse } = await visitor(browser);
  await someoneElse.goto(subject.href);
  await someoneElse.getByRole("button", { name: `Request the ${lastYear} paper` }).click();
  await expect(someoneElse.locator(`[data-missing-year="${lastYear}"]`)).toContainText("Requested.");
  await expect.poll(() => requestCount(subject.id, lastYear)).toBe(2);

  // The admin sees it, and its link opens the upload with the subject and year filled in.
  const admin = await (await browser.newContext({ storageState: adminState })).newPage();
  await admin.goto(`/admin/requests?q=${encodeURIComponent(subject.name)}`);
  const row = admin.locator("tr", { hasText: subject.name });
  await expect(row).toContainText(String(lastYear));
  await expect(row.getByRole("cell").nth(3)).toHaveText("2");
  await row.getByRole("link", { name: `Upload ${lastYear}` }).click();
  await expect(admin).toHaveURL(new RegExp(`/admin/resources/new\\?subject=${subject.id}&year=${lastYear}$`));
  await expect(admin.getByText(`${subject.name} ·`)).toBeVisible();
  await expect(admin.getByLabel("Exam year")).toHaveValue(String(lastYear));

  // A paper for that year is published (a draft, published from the admin).
  const [draft] = await sql<{ id: string }[]>`
    insert into resources (subject_id, kind, slug, title, year, status)
    values (${subject.id}, 'question_paper', ${`${lastYear}-fall`}, ${`${lastYear} Fall`}, ${lastYear}, 'draft')
    returning id`;
  await admin.goto(`/admin/resources/${draft.id}`);
  await admin.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(admin.getByRole("button", { name: "Move to drafts" })).toBeVisible();

  await admin.goto(`/admin/requests?q=${encodeURIComponent(subject.name)}`);
  await expect(admin.locator("tr", { hasText: subject.name })).toHaveCount(0);

  // And the subject page (cached before) asks only for the year still missing.
  await someoneElse.goto(subject.href);
  await expect(someoneElse.locator("#missing-years [data-missing-year]")).toHaveText([new RegExp(`^${lastYear - 1}`)]);
});

test("a subject with no papers asks for any year, not guessed ones", async ({ browser }) => {
  const subject = await newSubject("Paperless");
  const { page: student, ip } = await visitor(browser);
  await student.goto(subject.href);

  // One request for the subject, no list of years.
  const request = student.locator("#request-papers");
  await expect(request).toContainText("No question papers yet");
  await expect(request).toContainText("Nobody's sent a paper for this subject yet.");
  await expect(student.locator("#missing-years")).toHaveCount(0);
  await request.getByRole("button", { name: "Request papers for this subject" }).click();
  await expect(request).toContainText("Requested.");
  await expect.poll(() => anyYearCount(subject.id)).toBe(1);

  // This browser remembers, after a reload.
  await student.reload();
  await expect(request).toContainText("Requested.");
  await expect(request.getByRole("button", { name: "Request papers for this subject" })).toHaveCount(0);

  // The same visitor elsewhere still counts once; someone else counts too.
  const { page: sameVisitor } = await visitor(browser, ip);
  await sameVisitor.goto(subject.href);
  await sameVisitor.getByRole("button", { name: "Request papers for this subject" }).click();
  await expect(sameVisitor.locator("#request-papers")).toContainText("Requested.");
  const { page: someoneElse } = await visitor(browser);
  await someoneElse.goto(subject.href);
  await someoneElse.getByRole("button", { name: "Request papers for this subject" }).click();
  await expect(someoneElse.locator("#request-papers")).toContainText("Requested.");
  await expect.poll(() => anyYearCount(subject.id)).toBe(2);

  // The admin sees it as "Any year"; its link opens the upload with only the subject filled in.
  const admin = await (await browser.newContext({ storageState: adminState })).newPage();
  await admin.goto(`/admin/requests?q=${encodeURIComponent(subject.name)}`);
  const row = admin.locator("tr", { hasText: subject.name });
  await expect(row.getByRole("cell").nth(2)).toHaveText("Any year");
  await expect(row.getByRole("cell").nth(3)).toHaveText("2");
  await row.getByRole("link", { name: "Upload a paper" }).click();
  await expect(admin).toHaveURL(new RegExp(`/admin/resources/new\\?subject=${subject.id}$`));
  await expect(admin.getByText(`${subject.name} ·`)).toBeVisible();

  // The first paper is published (a draft, published from the admin).
  const [draft] = await sql<{ id: string }[]>`
    insert into resources (subject_id, kind, slug, title, year, status)
    values (${subject.id}, 'question_paper', ${`${lastYear}-fall`}, ${`${lastYear} Fall`}, ${lastYear}, 'draft')
    returning id`;
  await admin.goto(`/admin/resources/${draft.id}`);
  await admin.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(admin.getByRole("button", { name: "Move to drafts" })).toBeVisible();

  await admin.goto(`/admin/requests?q=${encodeURIComponent(subject.name)}`);
  await expect(admin.locator("tr", { hasText: subject.name })).toHaveCount(0);

  // And the subject page (cached before) shows the paper, with no request and no gaps (it's last year's).
  await someoneElse.goto(subject.href);
  await expect(someoneElse.getByRole("link", { name: new RegExp(`${lastYear} Fall`) }).first()).toBeVisible();
  await expect(someoneElse.locator("#request-papers")).toHaveCount(0);
  await expect(someoneElse.locator("#missing-years")).toHaveCount(0);
});
