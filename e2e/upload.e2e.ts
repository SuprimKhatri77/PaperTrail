import { randomUUID } from "node:crypto";

import { expect, type Page, test } from "@playwright/test";
import postgres from "postgres";

import { admin, adminState, databaseUrl, fakeStorageOrigin } from "./env";

/*
 * The main admin flow end to end: upload a PDF as a published paper, find it
 * on the public site, view it and download it.
 *
 * UploadThing is faked in the browser so no file reaches a real storage app:
 * the presign request to /api/uploadthing and the file PUT are answered here,
 * and the row UploadThing's callback would write (pending_uploads) is
 * inserted directly. Everything after that (the create action, the public
 * pages, the counters) is the real app.
 */

const sql = postgres(databaseUrl, { max: 2, onnotice: () => {} });
test.afterAll(() => sql.end());

test.use({ storageState: adminState });

// A one-page PDF; small enough to inline.
const pdf = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

test("an admin uploads a paper and a visitor views and downloads it", async ({ page }) => {
  const [subject] = await sql<{ id: string }[]>`select id from subjects where slug = 'microprocessor'`;
  await fakeUploadThing(page);

  const title = `E2E paper ${randomUUID().slice(0, 8)}`;
  await page.goto(`/admin/resources/new?subject=${subject.id}`);
  await expect(page.getByText("Microprocessor ·")).toBeVisible();
  await page.getByLabel("Exam year").fill("2024");
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page.locator('input[type="file"]').setInputFiles({ name: "paper.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.getByRole("button", { name: "Upload and publish" }).click();

  await expect(page).toHaveURL(/\/admin\/resources\/[0-9a-f-]{36}$/);
  const resourceId = page.url().split("/").pop()!;
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  // The public page, as a visitor would see it.
  const publicHref = await page.getByRole("link", { name: "View on the site" }).getAttribute("href");
  expect(publicHref).toMatch(/^\/u\/pokhara-university\/bca\/semester-1\/microprocessor\//);
  const visitor = await page.context().browser()!.newPage();
  await fakeUploadThing(visitor);
  await visitor.goto(publicHref!);
  await expect(visitor.getByRole("heading", { name: title })).toBeVisible();
  await expect(visitor.locator("iframe")).toHaveAttribute("src", new RegExp(`^${fakeStorageOrigin}/f/`));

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

/** Answers UploadThing's presign and upload requests, and serves the "stored" files. */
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
        insert into pending_uploads (storage_key, url, name, mime_type, size_bytes, uploaded_by)
        select ${key}, ${ufsUrl}, ${file.name}, ${file.type}, ${file.size}, id from "user" where email = ${admin.email}`;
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
