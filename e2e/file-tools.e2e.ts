import { expect, test, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";

/*
 * The free file tools: they run in the browser, so these drive the real pages with files made on the spot and read
 * what comes out.
 */

test.use({ viewport: { width: 390, height: 844 } });

/** A noisy JPEG (noise compresses badly, so the compressor has work to do), drawn by the page's own canvas. */
async function noisyJpeg(page: Page, width = 1600, height = 1200) {
  const base64 = await page.evaluate(
    ([w, h]) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
      const context = canvas.getContext("2d")!;
      const image = context.createImageData(w, h);
      for (let i = 0; i < image.data.length; i += 4) {
        image.data[i] = Math.random() * 255;
        image.data[i + 1] = (i / 4 / w) % 255;
        image.data[i + 2] = Math.random() * 255;
        image.data[i + 3] = 255;
      }
      context.putImageData(image, 0, 0);
      return canvas.toDataURL("image/jpeg", 0.95).split(",")[1]!;
    },
    [width, height],
  );
  return Buffer.from(base64, "base64");
}

async function pdfWithPages(count: number) {
  const doc = await PDFDocument.create();
  for (let page = 0; page < count; page++) doc.addPage([300, 400]).drawText(`Page ${page + 1}`, { x: 40, y: 340 });
  return Buffer.from(await doc.save());
}

test("the showcase lists every tool", async ({ page }) => {
  await page.goto("/tools");
  for (const name of [
    "Compress image",
    "Resize image",
    "Crop image",
    "Convert image",
    "Merge images",
    "Images to PDF",
    "Merge PDFs",
    "Compress PDF",
  ]) {
    await expect(page.getByRole("navigation", { name: "All free tools" }).getByRole("link", { name })).toBeVisible();
  }
});

test("a photo compresses under the size picked, and carries on into Images to PDF", async ({ page }) => {
  await page.goto("/tools/compress-image");
  const jpeg = await noisyJpeg(page);
  expect(jpeg.length).toBeGreaterThan(300 * 1024);

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose photos" }).click();
  await (await chooser).setFiles({ name: "exam-photo.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await page.getByText("100 KB", { exact: true }).click();
  await page.getByRole("button", { name: "Compress photo" }).click();

  const download = page.getByRole("button", { name: "Download", exact: true });
  await expect(download).toBeVisible({ timeout: 30_000 });
  const saving = page.waitForEvent("download");
  await download.click();
  const file = await saving;
  expect(file.suggestedFilename()).toBe("exam-photo-compressed.jpg");
  const bytes = await (await file.createReadStream()).toArray();
  const size = Buffer.concat(bytes).length;
  // Under 100 KB however the form counts a kilobyte.
  expect(size).toBeLessThanOrEqual(100 * 1000);
  expect(size).toBeGreaterThan(20 * 1024);

  await page.getByRole("link", { name: "Images to PDF" }).first().click();
  await expect(page).toHaveURL(/\/tools\/image-to-pdf$/);
  await expect(page.getByText("exam-photo-compressed.jpg")).toBeVisible();
  await expect(page.getByRole("button", { name: "Make PDF from 1 photo" })).toBeVisible();
});

test("PDFs merge in order, keeping only the pages asked for", async ({ page }) => {
  await page.goto("/tools/merge-pdf");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose PDFs" }).click();
  await (
    await chooser
  ).setFiles([
    { name: "first.pdf", mimeType: "application/pdf", buffer: await pdfWithPages(3) },
    { name: "second.pdf", mimeType: "application/pdf", buffer: await pdfWithPages(2) },
  ]);
  await expect(page.getByText("3 pages", { exact: true })).toBeVisible();

  const pages = page.getByRole("textbox", { name: "Pages to keep from first.pdf" });
  await pages.fill("x");
  await expect(page.getByText("Write pages like 1-3, 5")).toBeVisible();
  await expect(page.getByRole("button", { name: "Merge 2 PDFs" })).toBeDisabled();
  await pages.fill("3, 1");
  await page.getByRole("button", { name: "Merge 2 PDFs" }).click();

  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download", exact: true }).click();
  const file = await saving;
  const merged = await PDFDocument.load(Buffer.concat(await (await file.createReadStream()).toArray()));
  expect(merged.getPageCount()).toBe(4);
});

test("photos are put in order by dragging their grip, or with the keyboard", async ({ page }) => {
  await page.goto("/tools/image-to-pdf");
  const jpeg = await noisyJpeg(page, 200, 150);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose photos" }).click();
  await (
    await chooser
  ).setFiles(["one.jpg", "two.jpg", "three.jpg"].map((name) => ({ name, mimeType: "image/jpeg", buffer: jpeg })));
  const order = () => page.getByRole("main").locator("ol li p.truncate").allInnerTexts();
  await expect.poll(order).toEqual(["one.jpg", "two.jpg", "three.jpg"]);

  const grip = page.getByRole("button", { name: /^Reorder three\.jpg/ });
  const box = (await grip.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let step = 1; step <= 20; step++) await page.mouse.move(box.x + box.width / 2, box.y - step * 12);
  await page.mouse.up();
  await expect.poll(order).toEqual(["three.jpg", "one.jpg", "two.jpg"]);

  await page.getByRole("button", { name: /^Reorder one\.jpg/ }).focus();
  await page.keyboard.press("End");
  await expect.poll(order).toEqual(["three.jpg", "two.jpg", "one.jpg"]);
  await expect(page.getByRole("button", { name: /^Reorder one\.jpg, 3 of 3/ })).toBeFocused();

  await page.getByRole("button", { name: "Make PDF from 3 photos" }).click();
  const preview = page.getByRole("region", { name: "Your PDF" });
  await expect(preview.getByRole("button", { name: /^Open page/ })).toHaveCount(3);

  // A page opened large turns with the buttons under it on a phone, and with the arrows beside it on a wider
  // screen; the last page has no Next.
  await preview.getByRole("button", { name: "Open page 1", exact: true }).click();
  await expect(preview.getByText("Page 1 of 3")).toBeVisible();
  await expect(preview.getByRole("button", { name: "Previous page" })).toBeHidden();
  await preview.getByRole("button", { name: "Next", exact: true }).click();
  await expect(preview.getByText("Page 2 of 3")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(preview.getByRole("button", { name: "Next", exact: true })).toBeHidden();
  await preview.getByRole("button", { name: "Next page" }).click();
  await expect(preview.getByText("Page 3 of 3")).toBeVisible();
  await expect(preview.getByRole("button", { name: "Next page" })).toBeDisabled();
  await expect(preview.getByRole("img", { name: "Page 3" })).toBeVisible();
});
