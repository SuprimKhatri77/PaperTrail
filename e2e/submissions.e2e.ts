import { randomUUID } from "node:crypto";

import { type Browser, expect, type Page, test } from "@playwright/test";
import postgres from "postgres";

import { adminState, databaseUrl, fakeStorageOrigin } from "./env";

/*
 * Students sending in papers and notes, and the admin's review queue.
 *
 * UploadThing is faked in the browser as in upload.e2e.ts: the presign
 * request and the file PUT are answered here, and the row the completion
 * callback would write (submission_uploads) is inserted directly. The send
 * action, its rate limit and honeypot, the queue and approving or rejecting
 * are the real app.
 *
 * Each visitor gets its own made-up IP (x-real-ip), so the per-visitor rate
 * limit in Redis counts each test on its own and across reruns.
 */

const sql = postgres(databaseUrl, { max: 2, onnotice: () => {} });
test.afterAll(() => sql.end());
// In order, in one worker (see upload.e2e.ts).
test.describe.configure({ mode: "default" });

const pdf = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

/** A subject of its own (empty), beside Microprocessor, and its public URL. */
async function newSubject() {
  const suffix = randomUUID().slice(0, 8);
  const name = `Sent in ${suffix}`;
  const [subject] = await sql<{ id: string; href: string }[]>`
    insert into subjects (program_id, term, slug, name)
    select program_id, term, ${`sent-in-${suffix}`}, ${name} from subjects where slug = 'microprocessor' limit 1
    returning id, (
      select '/u/' || u.slug || '/' || p.slug || '/' || case p.term_system when 'annual' then 'year' else 'semester' end
        || '-' || subjects.term || '/' || subjects.slug
      from programs p join universities u on u.id = p.university_id where p.id = subjects.program_id
    ) as href`;
  return { ...subject, name };
}

/** A visitor with no session and an IP of its own. */
async function visitor(browser: Browser) {
  const ip = `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250) + 1).join(".")}`;
  const context = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": ip } });
  const page = await context.newPage();
  await fakeUploadThing(page);
  return page;
}

/** Opens the panel on a subject page and fills it in (without sending). */
async function fillForm(page: Page, fields: { year: string; exam?: string; name?: string; email?: string }) {
  await page.getByRole("button", { name: "Have a paper or notes we’re missing?" }).click();
  const panel = page.getByRole("dialog");
  await panel
    .locator('input[type="file"]')
    .setInputFiles({ name: "old-paper.pdf", mimeType: "application/pdf", buffer: pdf });
  await panel.getByLabel("Exam year").fill(fields.year);
  if (fields.exam) await panel.getByLabel("Exam", { exact: true }).fill(fields.exam);
  if (fields.name) await panel.getByLabel("Name").fill(fields.name);
  if (fields.email) await panel.getByLabel("Email").fill(fields.email);
  return panel;
}

test("a student sends in a paper, and it shows on the site once an admin approves it", async ({ browser }) => {
  const subject = await newSubject();
  const student = await visitor(browser);
  const name = `Sita ${randomUUID().slice(0, 6)}`;

  await student.goto(subject.href);
  const panel = await fillForm(student, { year: "2019", exam: "Back", name, email: "sita@example.com" });
  await panel.getByRole("button", { name: "Send it in" }).click();
  await expect(panel.getByText("Dhanyabad! It’s in the queue.")).toBeVisible();

  const [row] = await sql<{ id: string; kind: string; year: number; exam_label: string; submitter_name: string }[]>`
    select id, kind, year, exam_label, submitter_name from submissions where subject_id = ${subject.id}`;
  expect(row).toMatchObject({ kind: "question_paper", year: 2019, exam_label: "Back", submitter_name: name });

  // Not on the site while it waits.
  await student.goto(subject.href);
  await expect(student.getByText("No question papers yet")).toBeVisible();

  // The admin's queue lists it with the sender, and approving publishes it.
  const admin = await (await browser.newContext({ storageState: adminState })).newPage();
  await admin.goto("/admin/submissions");
  const queueRow = admin.locator("tr", { hasText: subject.name });
  await expect(queueRow).toContainText(name);
  await expect(queueRow).toContainText("2019 · Back");
  await queueRow.getByRole("link", { name: subject.name }).click();
  await expect(admin).toHaveURL(`/admin/submissions/${row.id}`);
  await expect(admin.getByText("old-paper.pdf")).toBeVisible();
  await expect(admin.getByLabel("Exam year")).toHaveValue("2019");
  const title = `Sent in paper ${randomUUID().slice(0, 6)}`;
  await admin.getByLabel("Title", { exact: true }).fill(title);
  await admin.getByRole("button", { name: "Approve and publish" }).click();
  await expect(admin).toHaveURL(/\/admin\/resources\/[0-9a-f-]{36}$/);
  await expect(admin.getByRole("heading", { name: title })).toBeVisible();

  const [published] = await sql<{ status: string; storage_key: string }[]>`
    select r.status, f.storage_key from resources r join resource_files f on f.resource_id = r.id
    where r.subject_id = ${subject.id}`;
  expect(published.status).toBe("published");
  expect(published.storage_key).toMatch(/^e2e-/);
  expect(await sql`select 1 from submissions where id = ${row.id}`).toHaveLength(0);

  // The subject page (cached before) shows it now, without the sender's name.
  await student.goto(subject.href);
  await expect(student.getByRole("link", { name: "Back" }).first()).toBeVisible();
  await expect(student.locator("body")).not.toContainText(name);
});

test("an admin rejects a submission, and it's gone", async ({ browser }) => {
  const subject = await newSubject();
  const [row] = await sql<{ id: string }[]>`
    with s as (
      insert into submissions (subject_id, kind, year) values (${subject.id}, 'question_paper', 2018) returning id
    )
    insert into submission_files (submission_id, kind, storage_key, url, name, mime_type, size_bytes)
    select id, 'pdf', ${`e2e-${randomUUID()}`}, ${`${fakeStorageOrigin}/f/rejected`}, 'blurry.pdf', 'application/pdf', 100
    from s returning submission_id as id`;

  const admin = await (await browser.newContext({ storageState: adminState })).newPage();
  await admin.goto(`/admin/submissions/${row.id}`);
  await expect(admin.getByText("blurry.pdf")).toBeVisible();
  await expect(admin.getByText("Anonymous")).toBeVisible();
  await admin.getByRole("button", { name: "Reject" }).click();
  await admin.getByRole("alertdialog").getByRole("button", { name: "Reject" }).click();
  await expect(admin).toHaveURL(/\/admin\/submissions$/);
  await expect(admin.locator("tr", { hasText: subject.name })).toHaveCount(0);

  expect(await sql`select 1 from submissions where id = ${row.id}`).toHaveLength(0);
  expect(await sql`select 1 from submission_files where submission_id = ${row.id}`).toHaveLength(0);
});

// With the upload faked, this checks the send action. The real upload route
// refuses a filled-in honeypot before anything reaches storage.
test("a bot that fills in the hidden field is thanked, and nothing is kept", async ({ browser }) => {
  const subject = await newSubject();
  const bot = await visitor(browser);
  await bot.goto(subject.href);
  const panel = await fillForm(bot, { year: "2020" });
  await panel
    .locator('input[name="website"]')
    .evaluate((input: HTMLInputElement) => (input.value = "https://spam.example"));
  await panel.getByRole("button", { name: "Send it in" }).click();
  await expect(panel.getByText("Dhanyabad! It’s in the queue.")).toBeVisible();

  expect(await sql`select 1 from submissions where subject_id = ${subject.id}`).toHaveLength(0);
  // Its upload is thrown away too.
  expect(
    await sql`select 1 from submission_uploads where name = 'old-paper.pdf' and created_at > now() - interval '1 minute'`,
  ).toHaveLength(0);
});

test("one visitor can send only so many in an hour", async ({ browser }) => {
  const subject = await newSubject();
  const student = await visitor(browser);
  await student.goto(subject.href);

  // The limit is 8 an hour (lib/submissions/rate-limit.ts).
  for (let sent = 0; sent < 8; sent++) {
    const panel = await fillForm(student, { year: String(2010 + sent) });
    await panel.getByRole("button", { name: "Send it in" }).click();
    await expect(panel.getByText("Dhanyabad! It’s in the queue.")).toBeVisible();
    await panel.getByRole("button", { name: "Done" }).click();
    await expect(panel).toBeHidden();
  }
  const panel = await fillForm(student, { year: "2009" });
  await panel.getByRole("button", { name: "Send it in" }).click();
  await expect(panel.getByRole("alert")).toContainText("Slow down, topper");

  expect(await sql`select 1 from submissions where subject_id = ${subject.id}`).toHaveLength(8);
});

/** Answers UploadThing's requests in the browser, as upload.e2e.ts does, for students' uploads. */
async function fakeUploadThing(page: Page) {
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "GET, HEAD, PUT, OPTIONS",
  };
  const uploads = new Map<string, { name: string; size: number; type: string }>();

  await page.route("**/api/uploadthing?*", async (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() !== "POST" || url.searchParams.get("actionType") !== "upload") {
      return route.continue();
    }
    expect(url.searchParams.get("slug")).toBe("submissionFiles");
    const { files } = route.request().postDataJSON() as { files: { name: string; size: number; type: string }[] };
    const presigned = files.map((file) => {
      const key = `e2e-${randomUUID()}`;
      uploads.set(key, file);
      return { key, name: file.name, customId: null, url: `${fakeStorageOrigin}/upload/${key}` };
    });
    await route.fulfill({ json: presigned });
  });

  await page.route(`${fakeStorageOrigin}/**`, async (route) => {
    const request = route.request();
    const [, kind, key] = new URL(request.url()).pathname.split("/");
    if (request.method() === "OPTIONS" || request.method() === "HEAD") {
      return route.fulfill({ status: 200, headers: cors });
    }
    if (kind === "upload" && request.method() === "PUT") {
      const file = uploads.get(key);
      if (!file) return route.fulfill({ status: 404, headers: cors });
      const ufsUrl = `${fakeStorageOrigin}/f/${key}`;
      // What the app's onUploadComplete callback writes when UploadThing calls it.
      await sql`
        insert into submission_uploads (storage_key, url, name, mime_type, size_bytes)
        values (${key}, ${ufsUrl}, ${file.name}, ${file.type}, ${file.size})`;
      return route.fulfill({
        headers: cors,
        json: { url: ufsUrl, appUrl: ufsUrl, ufsUrl, fileHash: "e2e", serverData: { key } },
      });
    }
    if (kind === "f" && request.method() === "GET") {
      return route.fulfill({ headers: cors, contentType: "application/pdf", body: pdf });
    }
    return route.fulfill({ status: 404, headers: cors });
  });
}
