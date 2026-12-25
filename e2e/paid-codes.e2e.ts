import { readFile } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";

import { expect, type Page, test } from "@playwright/test";

import { readZip } from "../lib/project-docs/stored-zip";
import { adminState } from "./env";
import { downloadWithCode, enterCode, makeCode, ownVisitor } from "./codes";

test.use(ownVisitor);

/*
 * Paid codes (lib/codes): writing and the preview are free, with a watermark on the pages; downloads ask for the
 * draft's code, checked on the server. These specs run on localhost, which isn't the live site, so every Word file
 * carries the staging stamp, as staging's do.
 */

async function startProposal(page: Page, title: string) {
  await page.goto("/tools/project-docs");
  await page.getByRole("button", { name: "Start writing" }).click();
  await page.getByLabel("Project title").fill(title);
  await page.getByLabel("Student 1 name").fill("Asha Rai");
}

/** The text of every page header in a downloaded Word file. */
async function headerText(path: string) {
  return readZip(new Uint8Array(await readFile(path)))
    .filter((entry) => /^word\/header\d+\.xml$/.test(entry.name))
    .map((entry) => (entry.method === 8 ? inflateRawSync(entry.data) : Buffer.from(entry.data)).toString("utf8"))
    .join("\n");
}

test("the preview is watermarked; Word asks for a code, refuses a wrong one, and stamps staging's files", async ({
  page,
  browser,
}) => {
  await startProposal(page, "Campus Lost and Found");
  const firstPage = page.locator(".pd-preview .pagedjs_page").first();
  await expect(firstPage).toBeVisible({ timeout: 30_000 });
  // The pages are laid out a moment before the preview's styles reach them.
  await expect
    .poll(() => firstPage.evaluate((node) => getComputedStyle(node, "::after").backgroundImage))
    .toContain("Hernehoraa%20preview");

  // A code that doesn't exist, then a report's code for this proposal: both refused in the dialog.
  await page.getByRole("button", { name: "Word" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Writing and the preview stay free.");
  await enterCode(page, "HH-0000-0000-0000");
  await expect(dialog).toContainText("That code doesn't exist.");
  await enterCode(page, await makeCode(browser, "report"));
  await expect(dialog).toContainText("That code is for another kind of document.");

  // The right one, typed loosely: the file comes, stamped on every page.
  const code = await makeCode(browser, "proposal");
  const download = page.waitForEvent("download");
  await enterCode(page, code.toLowerCase().replace(/-/g, " "));
  const word = await download;
  expect(await headerText((await word.path())!)).toContain("STAGING - NOT FOR SUBMISSION");
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "9 downloads left" })).toBeVisible();

  // The browser remembers the code for this draft: no dialog the second time.
  const [again] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Word" }).click(),
  ]);
  expect(again.suggestedFilename()).toBe("campus-lost-and-found-proposal.docx");
});

test("a Manual code doesn't open Write with AI, and a cancelled code stops downloading", async ({ page, browser }) => {
  await startProposal(page, "Smart Queue");
  const code = await makeCode(browser, "proposal");

  await page.getByRole("button", { name: "Write with AI" }).click();
  await page.getByRole("menuitem", { name: "Enter your code" }).click();
  await enterCode(page, code, "Get the prompt");
  await expect(page.getByRole("dialog")).toContainText("Write with AI comes with the AI prompt code.");
  await page.keyboard.press("Escape");

  await downloadWithCode(page, "Word", code);

  // The admin sees it used once, on one device, and cancels it.
  const admin = await browser.newContext({ storageState: adminState });
  const adminPage = await admin.newPage();
  await adminPage.goto("/admin/codes");
  const row = adminPage.getByRole("row").filter({ hasText: code.slice(-4) });
  await expect(row).toContainText("1 / 10");
  await expect(row).toContainText("1 / 2");
  await row.getByRole("button", { name: "Cancel" }).click();
  await expect(row).toContainText("Cancelled");
  await admin.close();

  await page.getByRole("button", { name: "Word" }).click();
  await expect(page.getByRole("dialog")).toContainText("That code was cancelled.");
});

test("the pricing page shows each tier's price for the document picked, with built-in AI coming soon", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#pricing").getByRole("link", { name: "See what a code covers" }).click();
  await expect(page).toHaveURL(/\/pricing$/);
  const manual = page.getByRole("listitem", { name: "Manual", exact: true });
  const aiPrompt = page.getByRole("listitem", { name: "AI prompt", exact: true });
  // A report by default; picking the proposal changes every price.
  await expect(manual).toContainText("Rs 250per report");
  await expect(aiPrompt).toContainText("Rs 350");
  await page.getByRole("group", { name: "Price for" }).getByText("Proposal").click();
  // Picked, after coming from the home page and its own switch (still in the document, hidden).
  await expect(page.getByRole("radio", { name: "Proposal" })).toBeChecked();
  await expect(manual).toContainText("Rs 150per proposal");
  await expect(aiPrompt).toContainText("Rs 250");
  // Hovering the picked document keeps its label light on the dark background.
  const picked = page.getByRole("group", { name: "Price for" }).getByText("Proposal");
  // The label fades between colours: compare them once each fade has finished.
  const settled = () =>
    picked.evaluate(async (el) => {
      await Promise.all(el.getAnimations().map((animation) => animation.finished));
      return getComputedStyle(el).color;
    });
  const light = await settled();
  await picked.hover();
  expect(await settled()).toBe(light);
  await expect(page.getByRole("listitem", { name: "Built-in AI, coming soon" })).toContainText("Coming soon");
  // On /pricing the card's button is an email asking for that code.
  await expect(aiPrompt.getByRole("link", { name: "Get this code" })).toHaveAttribute(
    "href",
    /^mailto:hello@hernehoraa\.com\?subject=Code%20for%20my%20proposal%20\(AI%20prompt\)$/,
  );
});
