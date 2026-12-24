import { randomUUID } from "node:crypto";

import { type BrowserContext, expect, type Route, test } from "@playwright/test";
import postgres from "postgres";

import { databaseUrl, fakeStorageOrigin } from "./env";

/*
 * A paper's PDF on a phone is drawn on the page with pdf.js, page by page; if it can't be drawn, the card with an
 * Open PDF button stays. Phones never get the iframe (a hidden one would still download the whole file); desktops
 * do.
 */

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
test.afterAll(() => sql.end());

/** A valid PDF of `pages` A4 pages, each with a filled box, and its cross-reference table. */
function pdfWithPages(pages: number) {
  const objects: string[] = [];
  const kids = Array.from({ length: pages }, (_, index) => `${3 + index * 2} 0 R`).join(" ");
  objects.push("<</Type/Catalog/Pages 2 0 R>>");
  objects.push(`<</Type/Pages/Kids[${kids}]/Count ${pages}>>`);
  for (let index = 0; index < pages; index++) {
    const content = `0.2 g 72 ${600 - index * 40} 300 120 re f`;
    objects.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents ${4 + index * 2} 0 R>>`);
    objects.push(`<</Length ${content.length}>>stream\n${content}\nendstream`);
  }
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = body.length;
    body += `${index + 1} 0 obj${object}endobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  body += `trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return body;
}

/**
 * Serves the paper's file at this site's /files/ link, as the service worker does (Playwright turns the worker
 * off, and doesn't intercept the storage host behind /files/'s redirect), and at the storage host for the iframe.
 */
async function serveFile(context: BrowserContext, body: string) {
  const fulfill = (route: Route) =>
    route.fulfill({ body, headers: { "content-type": "application/pdf", "access-control-allow-origin": "*" } });
  await context.route("**/files/e2e-storage/**", fulfill);
  await context.route(`${fakeStorageOrigin}/f/**`, fulfill);
}

async function seedPaper() {
  const suffix = randomUUID().slice(0, 8);
  const [subject] = await sql<{ id: string }[]>`
    insert into subjects (program_id, term, slug, name)
    select program_id, term, ${`phonepdf-${suffix}`}, ${`Phone PDF ${suffix}`} from subjects where slug = 'microprocessor'
    returning id`;
  const [paper] = await sql<{ id: string }[]>`
    insert into resources (subject_id, kind, slug, title, year, status, published_at)
    values (${subject.id}, 'question_paper', '2024-fall', '2024 Fall regular', 2024, 'published', now())
    returning id`;
  const key = `phonepdf-${suffix}`;
  await sql`
    insert into resource_files (resource_id, kind, storage_key, url, name, mime_type, size_bytes)
    values (${paper.id}, 'pdf', ${key}, ${`${fakeStorageOrigin}/f/${key}`}, '2024.pdf', 'application/pdf', 2000)`;
  return { key, path: `/u/pokhara-university/bca/semester-1/phonepdf-${suffix}/2024-fall` };
}

test("a phone draws the PDF's pages; a desktop gets the iframe", async ({ page, context }) => {
  const { key, path } = await seedPaper();
  await serveFile(context, pdfWithPages(2));

  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(path);
  const pages = page.getByRole("list", { name: "2024 Fall regular, 2 pages" });
  await expect(pages.getByText("Page 1 / 2")).toBeVisible();
  await expect(pages.getByRole("img", { name: "Page 1 of 2024 Fall regular" })).toBeVisible();
  // Drawn at the screen's width (and its pixel ratio): A4's shape, not an empty canvas.
  const drawn = await pages
    .getByRole("img", { name: "Page 1 of 2024 Fall regular" })
    .evaluate((canvas: HTMLCanvasElement) => ({
      width: canvas.width,
      height: canvas.height,
      inked: canvas
        .getContext("2d")!
        .getImageData(0, 0, canvas.width, canvas.height)
        .data.some((value, index) => index % 4 === 0 && value < 128),
    }));
  expect(drawn.width).toBeGreaterThan(300);
  expect(drawn.height / drawn.width).toBeCloseTo(842 / 595, 1);
  expect(drawn.inked).toBe(true);
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open PDF" })).toHaveCount(0);

  // Full screen works on a phone too, the pages scrolling under its bar.
  await page.getByRole("button", { name: "Full screen" }).click();
  await expect(page.getByRole("button", { name: "Exit full screen" })).toBeVisible();
  await expect(pages.getByRole("img", { name: "Page 2 of 2024 Fall regular" })).toBeAttached();
  await page.getByRole("button", { name: "Exit full screen" }).click();

  // The subject page's feed draws it too.
  await page.goto(path.replace(/\/2024-fall$/, ""));
  await expect(
    page.getByRole("list", { name: "2024 Fall regular, 2 pages" }).getByRole("img", { name: /^Page 1 of/ }),
  ).toBeVisible();

  // A desktop load gets the iframe from the start.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(path);
  await expect(page.locator("iframe")).toHaveAttribute("src", `/files/e2e-storage/${key}`);
});

test("a PDF that can't be drawn keeps the Open PDF card", async ({ page, context }) => {
  const { path } = await seedPaper();
  await serveFile(context, "not a pdf");
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(path);
  await expect(page.getByRole("link", { name: "Open PDF" })).toBeVisible();
  await expect(page.getByText("Loading pages…")).toHaveCount(0);
  await expect(page.getByRole("list", { name: /pages$/ })).toHaveCount(0);
});
