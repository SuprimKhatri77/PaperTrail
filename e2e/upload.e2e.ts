import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { crc32, deflateSync } from "node:zlib";

import { expect, test } from "@playwright/test";
import postgres from "postgres";

import { adminState, databaseUrl } from "./env";
import { fakeStorage } from "./fake-storage";

/*
 * The main admin flow end to end: upload a PDF as a published paper, find it
 * on the public site, view it and download it.
 *
 * Storage is faked in the browser (e2e/fake-storage.ts), so no file reaches
 * a real bucket. Everything after the upload (the create action, the public
 * pages, the counters) is the real app.
 */

const sql = postgres(databaseUrl, { max: 2, onnotice: () => {} });
test.afterAll(() => sql.end());
// In order, in one worker: with fullyParallel a worker could run one of these,
// leave for another file (which ends this connection in afterAll) and come
// back to a closed one.
test.describe.configure({ mode: "default" });

test.use({ storageState: adminState });

// A one-page PDF; small enough to inline.
const pdf = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

/** A blank RGB PNG of the given size, built by hand (no image library needed). */
function png(width: number, height: number) {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  const rows = Buffer.alloc((width * 3 + 1) * height, 0xff);
  for (let row = 0; row < height; row++) rows[row * (width * 3 + 1)] = 0; // filter: none
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
const scan = png(30, 42);

/** The form stays open after an upload: open the new paper from its "Uploaded just now" list. */
async function openUploaded(page: import("@playwright/test").Page, title: string) {
  await page.getByRole("link", { name: title, exact: true }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/admin\/resources\/[0-9a-f-]{36}$/);
  return page.url().split("/").pop()!;
}

/** An exam label of its own, so reruns and other specs on this subject aren't the same paper. */
const exam = () => `E2E ${randomUUID().slice(0, 8)}`;

test("an admin uploads a paper and a visitor views and downloads it", async ({ page }) => {
  const [subject] = await sql<{ id: string }[]>`select id from subjects where slug = 'microprocessor'`;
  await fakeStorage(page, sql, { route: "resource", files: { pdf, image: scan } });

  const title = `E2E paper ${randomUUID().slice(0, 8)}`;
  await page.goto(`/admin/resources/new?subject=${subject.id}`);
  await expect(page.getByText("Microprocessor ·")).toBeVisible();
  await page.getByLabel("Exam year").fill("2024");
  await page.getByLabel("Exam", { exact: true }).fill(exam());
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "paper.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.getByRole("button", { name: "Upload and publish" }).click();

  const resourceId = await openUploaded(page, title);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  // A new question paper goes above the papers already there (other specs
  // upload to this subject at the same time, so only older ones count).
  const [placed] = await sql<{ first: boolean }[]>`
    select r.position <= all (
      select position from resources
      where subject_id = r.subject_id and kind = r.kind and created_at < r.created_at
    ) as first
    from resources r where r.id = ${resourceId}`;
  expect(placed.first).toBe(true);

  // The public page, as a visitor would see it.
  const publicHref = await page.getByRole("link", { name: "View on the site" }).getAttribute("href");
  expect(publicHref).toMatch(/^\/u\/pokhara-university\/bca\/semester-1\/microprocessor\//);
  const visitor = await page.context().browser()!.newPage();
  await fakeStorage(visitor, sql, { route: "resource", files: { pdf, image: scan } });
  await visitor.goto(publicHref!);
  await expect(visitor.getByRole("heading", { name: title })).toBeVisible();
  // Through this site (/stored/<key>), so the service worker can keep it for offline.
  await expect(visitor.locator("iframe")).toHaveAttribute("src", /^\/stored\/incoming\/[0-9a-f-]{36}\.pdf$/);

  // Full screen: a bar with the title and a way out.
  await visitor.getByRole("button", { name: "Full screen" }).click();
  const exit = visitor.getByRole("button", { name: /Exit full screen/ });
  await expect(exit).toBeVisible();
  await expect(visitor.locator("[data-fullscreen]")).toContainText(title);
  await exit.click();
  await expect(visitor.locator("[data-fullscreen]")).toHaveCount(0);

  const counted = visitor.waitForRequest(
    (request) => request.method() === "POST" && request.url().endsWith(`/api/resources/${resourceId}/download`),
  );
  const download = visitor.waitForEvent("download");
  await visitor.getByRole("link", { name: "Download" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  await counted;
  await visitor.close();

  // The subject page lists it.
  await page.goto(publicHref!.split("/").slice(0, -1).join("/"));
  await expect(page.getByRole("link", { name: title }).first()).toBeVisible();
});

// After an upload the form stays for the next one: same subject, kind and
// publish switch, the rest cleared, and a list of what went up. Next keeps the
// last few pages mounted (hidden) after navigating away, so leaving must still
// reset it, or the next visit would come back to the last subject and list.
test("the upload form stays for the next upload, warns about the same paper twice, and starts fresh after leaving", async ({
  page,
}) => {
  const [subject] = await sql<{ id: string }[]>`select id from subjects where slug = 'microprocessor'`;
  await fakeStorage(page, sql, { route: "resource", files: { pdf, image: scan } });

  // Hidden pages stay in the document: only the visible form counts.
  const form = page.locator("form").filter({ visible: true });
  const uploadedList = page.locator("section", { has: page.getByRole("heading", { name: "Uploaded just now" }) });
  async function upload(title: string, label: string) {
    await form.getByLabel("Exam year").fill("2022");
    await form.getByLabel("Exam", { exact: true }).fill(label);
    await form.getByLabel("Title", { exact: true }).fill(title);
    await form
      .locator('input[type="file"]')
      .setInputFiles({ name: "paper.pdf", mimeType: "application/pdf", buffer: pdf });
    await form.getByRole("button", { name: "Upload and publish" }).click();
  }

  await page.goto(`/admin/resources/new?subject=${subject.id}`);
  await expect(page.getByText("Microprocessor ·")).toBeVisible();
  const first = `E2E first ${randomUUID().slice(0, 8)}`;
  const firstExam = exam();
  await upload(first, firstExam);

  // Still on the form: the subject kept, the files and title cleared, the year ready to type.
  await expect(uploadedList.getByRole("link", { name: first })).toBeVisible();
  await expect(uploadedList.getByRole("status")).toHaveText(`Published: ${first}`);
  await expect(page).toHaveURL(/\/admin\/resources\/new/);
  await expect(form).toContainText("Microprocessor ·");
  await expect(form).toContainText("None added yet");
  await expect(form.getByLabel("Title", { exact: true })).toHaveValue("");
  await expect(form.getByLabel("Exam", { exact: true })).toHaveValue("");
  await expect(form.getByLabel("Exam year")).toBeFocused();

  // The next one needs no subject picked again.
  const second = `E2E second ${randomUUID().slice(0, 8)}`;
  await upload(second, exam());
  await expect(uploadedList.getByRole("link")).toHaveText([second, first]);

  // The first one again (same year and exam): a warning, then "Upload anyway".
  const again = `E2E again ${randomUUID().slice(0, 8)}`;
  await upload(again, firstExam);
  await expect(form.getByText(`“${first}” is already on this subject.`)).toBeVisible();
  await form.getByRole("button", { name: "Upload anyway" }).click();
  await expect(uploadedList.getByRole("link")).toHaveText([again, second, first]);

  // Hide takes one back to drafts.
  await uploadedList.locator("li", { hasText: again }).getByRole("button", { name: "Hide" }).click();
  await expect(uploadedList.locator("li", { hasText: again })).toContainText("· draft");
  await expect(uploadedList.getByRole("status")).toHaveText(`Moved to drafts: ${again}`);
  await expect
    .poll(async () => (await sql<{ status: string }[]>`select status from resources where title = ${again}`)[0]?.status)
    .toBe("draft");

  // Away and back from the sidebar (client-side navigations): a new, empty form.
  await page
    .getByRole("navigation", { name: "Admin" })
    .getByRole("link", { name: "Papers and notes", exact: true })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/resources$/);
  await page.getByRole("link", { name: "Upload", exact: true }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/admin\/resources\/new$/);
  await expect(form).toContainText("Not chosen yet");
  await expect(form).toContainText("None added yet");
  await expect(page.getByRole("heading", { name: "Uploaded just now" }).filter({ visible: true })).toHaveCount(0);
});

test("the subject search shimmers while it loads, and its hover doesn't stay behind when the results go", async ({
  page,
}) => {
  await page.goto("/admin/resources/new");
  const search = page.getByLabel("Find the subject");
  const loading = page.getByTestId("subject-options-loading");
  const option = page.getByRole("option", { name: /Microprocessor/ }).first();

  // Typing: shimmer rows while the search waits and loads, then the matches.
  await search.fill("Microprocessor");
  await expect(loading).toBeVisible();
  await expect(option).toBeVisible();
  await expect(loading).toHaveCount(0);

  // Pointing at a match, then typing something with none: the highlight goes with the rows.
  await option.hover();
  const glide = page.locator(".hover-glide").filter({ visible: true }).first();
  await expect(glide).toHaveClass(/opacity-100/);
  await search.fill("zzzz no such subject");
  await expect(page.getByText("No subject matches.")).toBeVisible();
  await expect(glide).toHaveClass(/opacity-0/);
});

test("a save whose upload expired uploads the file again on the next save", async ({ page }) => {
  const [subject] = await sql<{ id: string }[]>`select id from subjects where slug = 'microprocessor'`;
  // The first file reaches storage but its pending row is gone by the save, as after the cleanup cron.
  const uploads = await fakeStorage(page, sql, { route: "resource", files: { pdf, image: scan }, expireFirst: true });

  const title = `E2E expired ${randomUUID().slice(0, 8)}`;
  await page.goto(`/admin/resources/new?subject=${subject.id}`);
  await expect(page.getByText("Microprocessor ·")).toBeVisible();
  await page.getByLabel("Exam year").fill("2021");
  await page.getByLabel("Exam", { exact: true }).fill(exam());
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "paper.pdf", mimeType: "application/pdf", buffer: pdf });
  const save = page.getByRole("button", { name: "Upload and publish" });
  await save.click();
  await expect(page.getByText("Some files didn't finish uploading, or expired.")).toBeVisible();
  expect(uploads.started).toBe(1);

  // Saving again uploads the file again instead of reusing the expired key.
  await save.click();
  await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
  expect(uploads.started).toBe(2);
});

test("a removed file is uploaded again when it's added back", async ({ page }, testInfo) => {
  const [subject] = await sql<{ id: string }[]>`select id from subjects where slug = 'microprocessor'`;
  const uploads = await fakeStorage(page, sql, { route: "resource", files: { pdf, image: scan } });

  const title = `E2E re-added ${randomUUID().slice(0, 8)}`;
  await page.goto(`/admin/resources/new?subject=${subject.id}`);
  await expect(page.getByText("Microprocessor ·")).toBeVisible();
  // A file on disk, so adding it back is the same file (same name, size and modified time), as for a person.
  const file = testInfo.outputPath("paper.pdf");
  await writeFile(file, pdf);
  // The first save's request to the server is dropped: the file is uploaded, the save fails.
  let dropped = false;
  await page.route("**/admin/resources/new*", async (route) => {
    if (route.request().method() === "POST" && !dropped) {
      dropped = true;
      return route.abort();
    }
    return route.continue();
  });
  await page.getByLabel("Exam year").fill("2020");
  await page.getByLabel("Exam", { exact: true }).fill(exam());
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page.locator('input[type="file"]').setInputFiles(file);
  const save = page.getByRole("button", { name: "Upload and publish" });
  await save.click();
  await expect.poll(() => dropped).toBe(true);
  await expect(save).toBeEnabled();
  expect(uploads.started).toBe(1);

  await page.getByRole("button", { name: "Remove paper.pdf" }).click();
  await page.locator('input[type="file"]').setInputFiles(file);
  await save.click();
  await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
  expect(uploads.started).toBe(2);
});

test("scanned pages keep their size, so the page doesn't jump while they load", async ({ page }) => {
  const [subject] = await sql<{ id: string }[]>`select id from subjects where slug = 'microprocessor'`;
  await fakeStorage(page, sql, { route: "resource", files: { pdf, image: scan } });

  const title = `E2E scan ${randomUUID().slice(0, 8)}`;
  await page.goto(`/admin/resources/new?subject=${subject.id}`);
  await expect(page.getByText("Microprocessor ·")).toBeVisible();
  await page.getByLabel("Exam year").fill("2023");
  await page.getByLabel("Exam", { exact: true }).fill(exam());
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page.locator('input[type="file"]').setInputFiles({ name: "page-1.png", mimeType: "image/png", buffer: scan });
  await page.getByRole("button", { name: "Upload and publish" }).click();
  const resourceId = await openUploaded(page, title);

  const [file] = await sql<{ width: number; height: number }[]>`
    select width, height from resource_files where resource_id = ${resourceId}`;
  expect(file).toEqual({ width: 30, height: 42 });

  const publicHref = await page.getByRole("link", { name: "View on the site" }).getAttribute("href");
  await page.goto(publicHref!);
  const image = page.getByRole("img", { name: `Page 1 of ${title}` });
  await expect(image).toHaveAttribute("width", "30");
  await expect(image).toHaveAttribute("height", "42");
});

// Several PDFs at once: details guessed from the file names, one paper each,
// each landing in its year's place among the subject's papers. A row the
// guess can't fill (no year) blocks the batch until it's fixed.
test("an admin uploads several papers at once", async ({ page }) => {
  const suffix = randomUUID().slice(0, 8);
  const [subject] = await sql<{ id: string }[]>`
    insert into subjects (program_id, term, slug, name)
    select program_id, term, ${`bulk-${suffix}`}, ${`Bulk ${suffix}`} from subjects where slug = 'microprocessor'
    returning id`;
  // Already there: a newer paper and an older one.
  for (const [year, position] of [
    [2025, 0],
    [2021, 1],
  ]) {
    await sql`
      insert into resources (subject_id, kind, slug, title, year, status, published_at, position)
      values (${subject.id}, 'question_paper', ${`${year}-fall`}, ${`${year} Fall regular`}, ${year}, 'published', now(), ${position})`;
  }
  await fakeStorage(page, sql, { route: "resource", files: { pdf, image: scan } });

  await page.goto(`/admin/resources/bulk?subject=${subject.id}`);
  await expect(page.getByText(`Bulk ${suffix} ·`)).toBeVisible();
  const file = (name: string) => ({
    name,
    mimeType: "application/pdf",
    buffer: Buffer.concat([pdf, Buffer.from(name)]),
  });
  await page
    .getByLabel("Choose PDFs")
    .setInputFiles([file("BIT_2022_Spring_back.pdf"), file("2024 Fall regular.pdf"), file("scan.pdf")]);

  const table = page.getByRole("table", { name: "Files to upload" });
  await expect(table.getByLabel("Year for 2024 Fall regular.pdf")).toHaveValue("2024");
  await expect(table.getByLabel("Exam for BIT_2022_Spring_back.pdf")).toHaveValue("Spring back");
  await expect(table.getByLabel("Title for 2024 Fall regular.pdf")).toHaveAttribute("placeholder", "2024 Fall regular");

  // No year in "scan.pdf": nothing uploads until it has one.
  await page.getByRole("button", { name: "Upload 3 and publish" }).click();
  await expect(page.getByText("Fix the row marked in red first.")).toBeVisible();
  await table.getByLabel("Year for scan.pdf").fill("2023");
  await table.getByLabel("Title for scan.pdf").fill(`Scanned 2023 ${suffix}`);
  await page.getByRole("button", { name: "Upload 3 and publish" }).click();

  await expect(page.getByText("3 question papers published.")).toBeVisible();
  await expect(table.getByRole("link", { name: "Saved" })).toHaveCount(3);
  await expect(page.getByText("Each one went to its place in the subject's list (newest year first).")).toBeVisible();

  const rows = await sql<{ title: string; year: number; exam_label: string | null; status: string }[]>`
    select title, year, exam_label, status from resources where subject_id = ${subject.id} order by position`;
  expect(rows).toEqual([
    { title: "2025 Fall regular", year: 2025, exam_label: null, status: "published" },
    { title: "2024 Fall regular", year: 2024, exam_label: "Fall regular", status: "published" },
    { title: `Scanned 2023 ${suffix}`, year: 2023, exam_label: null, status: "published" },
    { title: "2022 Spring back", year: 2022, exam_label: "Spring back", status: "published" },
    { title: "2021 Fall regular", year: 2021, exam_label: null, status: "published" },
  ]);
});

// One PDF with papers from several years: a range in the year field, shown
// as such on the site, and found under each of its years.
test("a paper can cover a range of years", async ({ page }) => {
  const suffix = randomUUID().slice(0, 8);
  const name = `Range ${suffix}`;
  const [subject] = await sql<{ id: string }[]>`
    insert into subjects (program_id, term, slug, name)
    select program_id, term, ${`range-${suffix}`}, ${name} from subjects where slug = 'microprocessor'
    returning id`;
  await fakeStorage(page, sql, { route: "resource", files: { pdf, image: scan } });

  // The bulk upload reads it from the file name.
  await page.goto(`/admin/resources/bulk?subject=${subject.id}`);
  await expect(page.getByText(`${name} ·`)).toBeVisible();
  await page
    .getByLabel("Choose PDFs")
    .setInputFiles({ name: "BCA_2022-2024 Fall.pdf", mimeType: "application/pdf", buffer: pdf });
  const table = page.getByRole("table", { name: "Files to upload" });
  await expect(table.getByLabel("Year for BCA_2022-2024 Fall.pdf")).toHaveValue("2022-2024");
  await expect(table.getByLabel("Title for BCA_2022-2024 Fall.pdf")).toHaveAttribute("placeholder", "2022–2024 Fall");

  // The single upload takes it typed, short form included.
  await page.goto(`/admin/resources/new?subject=${subject.id}`);
  await expect(page.getByText(`${name} ·`)).toBeVisible();
  await page.getByLabel("Exam year").fill("2022-24");
  await page.getByLabel("Exam", { exact: true }).fill("Fall");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "papers.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.getByRole("button", { name: "Upload and publish" }).click();
  await openUploaded(page, "2022–2024 Fall");
  await expect(page.getByRole("heading", { name: "2022–2024 Fall" })).toBeVisible();
  // By role: the upload page, kept mounted and hidden, has an Exam year too.
  await expect(page.getByRole("textbox", { name: "Exam year" })).toHaveValue("2022-2024");

  const [row] = await sql<{ year: number; year_from: number; slug: string }[]>`
    select year, year_from, slug from resources where subject_id = ${subject.id}`;
  expect(row).toEqual({ year: 2024, year_from: 2022, slug: "2022-2024-fall" });

  // The subject page heads it with its years; /papers finds it under 2023.
  const publicHref = await page.getByRole("link", { name: "View on the site" }).getAttribute("href");
  await page.goto(publicHref!.split("/").slice(0, -1).join("/"));
  await expect(page.getByText("2022–2024", { exact: true }).first()).toBeVisible();
  await page.goto(`/papers?q=${encodeURIComponent(name)}&year=2023`);
  await expect(page.getByRole("link", { name: "2022–2024 Fall" })).toBeVisible();
  await page.goto(`/papers?q=${encodeURIComponent(name)}&year=2021`);
  await expect(page.getByRole("link", { name: "2022–2024 Fall" })).toHaveCount(0);
});

// A long subject name stays on one line in the picker and the summary: it's
// cut short there, and the page never gets wider than a phone.
test("on a phone the bulk upload fits the screen, with a long subject name", async ({ page }) => {
  const suffix = randomUUID().slice(0, 8);
  const name = `Mathematical Foundation and Computer Network ${suffix}`;
  const [subject] = await sql<{ id: string }[]>`
    insert into subjects (program_id, term, slug, name, code)
    select program_id, term, ${`long-${suffix}`}, ${name}, 'MTH 330' from subjects where slug = 'microprocessor'
    returning id`;
  // Uploaded to just now, so it heads the picker's "recently uploaded to".
  await sql`
    insert into resources (subject_id, kind, slug, title, year, status, published_at, position)
    values (${subject.id}, 'question_paper', '2024-fall', '2024 Fall regular', 2024, 'published', now(), 0)`;
  await page.setViewportSize({ width: 375, height: 812 });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

  await page.goto("/admin/resources/bulk");
  await page.getByRole("option", { name: new RegExp(name) }).waitFor();
  expect(await fits()).toBe(true);

  await page.getByRole("option", { name: new RegExp(name) }).click();
  await expect(page.getByRole("button", { name: "Change" })).toBeVisible();
  expect(await fits()).toBe(true);
});
