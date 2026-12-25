import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";
import type postgres from "postgres";

import { admin, fakeFilesOrigin } from "./env";

/*
 * R2 faked in the browser, so no file reaches a real bucket: the uploader's
 * two requests (/api/uploads to sign, /api/uploads/complete to record) and
 * the PUT to the signed URL are answered here, and the row the complete step
 * writes after checking the file and moving it out of uploads/
 * (pending_uploads or submission_uploads) is inserted directly. Files are then served from the faked files domain.
 * Everything after that (saving, the public pages, the counters) is the real
 * app. Without R2 credentials the app doesn't file uploads under readable
 * keys, so rows keep their incoming/ or submissions/ key.
 */

const signedOrigin = "https://e2e-bucket.r2.test";
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET, HEAD, PUT, OPTIONS",
};
const extensions: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function fakeStorage(
  page: Page,
  sql: postgres.Sql,
  {
    route: expected,
    files: served,
    expireFirst = false,
  }: {
    route: "resource" | "submission";
    /** What a GET of a stored file answers, by its type. */
    files: { pdf: Buffer; image?: Buffer };
    /** Answer the first batch's complete without recording it, as if the files expired. */
    expireFirst?: boolean;
  },
) {
  /** Upload batches so far. */
  const counts = { started: 0 };
  const uploads = new Map<string, { type: string; size: number }>();

  await page.route("**/api/uploads", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const body = route.request().postDataJSON() as { for: string; files: { type: string; size: number }[] };
    if (body.for !== expected)
      return route.fulfill({ status: 400, json: { error: `Expected uploads for ${expected}` } });
    counts.started++;
    const files = body.files.map((file) => {
      const key = `uploads/${expected}/${randomUUID()}.${extensions[file.type]}`;
      uploads.set(key, file);
      return { key, uploadUrl: `${signedOrigin}/${key}?X-Amz-Signature=e2e` };
    });
    await route.fulfill({ json: { files } });
  });

  await page.route(`${signedOrigin}/**`, async (route) => {
    const method = route.request().method();
    if (method === "OPTIONS") return route.fulfill({ status: 200, headers: cors });
    const key = new URL(route.request().url()).pathname.slice(1);
    return route.fulfill({ status: method === "PUT" && uploads.has(key) ? 200 : 404, headers: cors });
  });

  await page.route("**/api/uploads/complete", async (route) => {
    const body = route.request().postDataJSON() as { for: string; files: { key: string; name: string }[] };
    const batch = counts.started;
    // Checked files move out of uploads/, as the real complete step does.
    const prefix = expected === "resource" ? "incoming" : "submissions";
    const rows = body.files.map((file) => {
      const key = file.key.replace(`uploads/${expected}/`, `${prefix}/`);
      const upload = uploads.get(file.key)!;
      uploads.set(key, upload);
      return { ...file, ...upload, key };
    });
    if (!(expireFirst && batch === 1)) {
      for (const row of rows) {
        const url = `${fakeFilesOrigin}/${row.key}`;
        if (expected === "resource") {
          await sql`
            insert into pending_uploads (storage_key, url, name, mime_type, size_bytes, uploaded_by)
            select ${row.key}, ${url}, ${row.name}, ${row.type}, ${row.size}, id from "user" where email = ${admin.email}`;
        } else {
          await sql`
            insert into submission_uploads (storage_key, url, name, mime_type, size_bytes)
            values (${row.key}, ${url}, ${row.name}, ${row.type}, ${row.size})`;
        }
      }
    }
    await route.fulfill({ json: { files: rows.map((row) => ({ key: row.key, name: row.name, size: row.size })) } });
  });

  await page.route(`${fakeFilesOrigin}/**`, async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS" || request.method() === "HEAD")
      return route.fulfill({ status: 200, headers: cors });
    const key = new URL(request.url()).pathname.slice(1);
    const image = uploads.get(key)?.type.startsWith("image/") && served.image;
    return route.fulfill({
      headers: cors,
      contentType: image ? "image/png" : "application/pdf",
      body: image ? served.image : served.pdf,
    });
  });

  return counts;
}
