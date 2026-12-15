import { readFile } from "node:fs/promises";

import { expect, type Page, test } from "@playwright/test";

/*
 * The project proposal writer (/tools/project-docs): start a draft, fill the
 * cover and a section, see the A4 pages and the contents numbers, keep the
 * draft across a reload, download Word and a draft file, and open it again.
 * Everything runs in the browser; no database.
 */

const preview = (page: Page) => page.locator(".pd-preview .pagedjs_pages");

/** Waits until the pages show `text` and the preview says it's up to date. */
async function pagesShow(page: Page, text: string) {
  await expect(preview(page)).toContainText(text, { timeout: 20_000 });
  await expect(page.getByText("Up to date")).toBeVisible();
}

test("write a proposal, preview its pages, keep and reopen the draft", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await page.getByText("Approved minor project").click();
  await page.getByRole("button", { name: "Start writing" }).click();

  await page.getByLabel("Project title").fill("Campus Lost and Found");
  await page.getByLabel("College", { exact: true }).fill("Test College of Technology");
  await page.getByLabel("Student 1 name").fill("Asha Rai");
  await page.getByLabel("PU Reg. No.").fill("2024-1-53-0101");
  await page.getByLabel("Exam Roll No.").fill("24530301");

  const intro = page.getByLabel("Context and Importance text");
  await intro.fill("**Context:** students lose things on campus.\n- Phones\n- ID cards");

  // Cover, contents and body, laid out as A4 pages.
  await pagesShow(page, '"Campus Lost and Found"');
  await expect(preview(page)).toContainText("ASHA RAI");
  await expect(preview(page)).toContainText("[PU Reg.No- 2024-1-53-0101, Exam Roll No. 24530301]");
  await expect(preview(page).locator("h2", { hasText: "1. Introduction" })).toBeVisible();
  await expect(preview(page).locator("h3", { hasText: "1.1 Context and Importance" })).toBeVisible();
  await expect(preview(page).locator("li", { hasText: "ID cards" })).toBeVisible();
  // Contents entries get the body page their heading is on (the body starts at 1).
  await expect(preview(page).locator('.pd-toc a', { hasText: "1. Introduction" })).toHaveAttribute("data-page", "1");
  expect(await preview(page).locator(".pagedjs_page").count()).toBeGreaterThanOrEqual(4);

  // The draft survives a reload (IndexedDB).
  await expect(page.getByText("Saved in this browser")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Project title")).toHaveValue("Campus Lost and Found");

  // Word file.
  const [word] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Word" }).click()]);
  expect(word.suggestedFilename()).toBe("campus-lost-and-found-proposal.docx");
  const docx = await readFile((await word.path())!);
  expect(docx.subarray(0, 2).toString()).toBe("PK");
  expect(docx.length).toBeGreaterThan(5_000);

  // Draft file out, a new proposal (the college and students stay), then the draft back in.
  const [draft] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Draft file" }).click()]);
  const draftPath = (await draft.path())!;
  await page.getByRole("button", { name: "New" }).click();
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByLabel("Project title")).toHaveValue("");
  await expect(page.getByLabel("College", { exact: true })).toHaveValue("Test College of Technology");
  await expect(page.getByRole("region", { name: /^2 Aim and Scope/ })).toBeVisible();

  await page.locator('input[type=file][accept*="json"]').setInputFiles(draftPath);
  await expect(page.getByLabel("Project title")).toHaveValue("Campus Lost and Found");
  await expect(page.getByLabel("Context and Importance text")).toHaveValue(/students lose things/);
});

test("removing a section with writing in it asks first", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await page.getByRole("button", { name: "Start writing" }).click();
  const intro = page.getByRole("region", { name: /^1 Introduction/ });
  await intro.getByLabel("Introduction text").fill("Some writing.");
  await intro.getByRole("button", { name: "Remove section" }).first().click();
  await expect(page.getByRole("alertdialog")).toContainText("Remove 1 Introduction?");
  await page.getByRole("button", { name: "Keep it" }).click();
  await expect(intro).toBeVisible();

  await intro.getByRole("button", { name: "Remove section" }).first().click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("region", { name: /^1 Aim and Scope/ })).toBeVisible();
});

test("Save as PDF right after typing prints the new text", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await page.getByRole("button", { name: "Start writing" }).click();
  await pagesShow(page, "Table of Contents");
  // Record what would print instead of opening the dialog.
  await page.evaluate(() => {
    window.print = () => {
      (window as unknown as { printed: string }).printed = document.querySelector("#pd-print-host")?.textContent ?? "";
      window.dispatchEvent(new Event("afterprint"));
    };
  });
  await page.getByLabel("Project title").fill("Printed Right Away");
  await page.getByRole("button", { name: "Save as PDF" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed?: string }).printed ?? "")).toContain(
    '"Printed Right Away"',
  );
  // The pages are back in the preview afterwards.
  await expect(preview(page)).toContainText('"Printed Right Away"');
});

test("a second tab that saves makes the first one stop saving", async ({ context }) => {
  const first = await context.newPage();
  await first.goto("/tools/project-docs");
  await first.getByRole("button", { name: "Start writing" }).click();
  await first.getByLabel("Project title").fill("From the first tab");
  await expect(first.getByText("Saved in this browser")).toBeVisible();

  const second = await context.newPage();
  await second.goto("/tools/project-docs");
  await expect(second.getByLabel("Project title")).toHaveValue("From the first tab");
  await second.getByLabel("Project title").fill("From the second tab");
  await expect(second.getByText("Saved in this browser")).toBeVisible();

  await expect(first.getByText("Changed in another tab; this tab no longer saves.")).toBeVisible();
  await first.getByLabel("Project title").fill("Stale edit");
  await second.reload();
  await expect(second.getByLabel("Project title")).toHaveValue("From the second tab");
});

test("write a report next to the proposal: each kind keeps its own draft", async ({ page }) => {
  await page.goto("/tools/project-docs");
  // A fresh browser opens the proposal.
  await expect(page.getByRole("heading", { name: "Start a project proposal" })).toBeVisible();

  await page.getByRole("tab", { name: "Report" }).click();
  await expect(page.getByRole("heading", { name: "Start a project report" })).toBeVisible();
  await page.getByRole("button", { name: "Start writing" }).click();

  await page.getByLabel("Project title").fill("Campus Lost and Found");
  await page.getByLabel("Student 1 name").fill("Asha Rai");
  await page.getByLabel("Supervisor", { exact: true }).fill("Mr. Ram Sharma");

  await pagesShow(page, "Student Declaration");
  await expect(preview(page)).toContainText("Letter of Approval");
  await expect(preview(page)).toContainText("Asha Rai");
  // Front pages count in roman numerals (i, ii, …). The footer number is generated content that the DOM can't
  // show, so check that the footer's counter is the roman one.
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.querySelectorAll(".pd-preview .pagedjs_margin-bottom-center > .pagedjs_margin-content")].map(
          (element) => getComputedStyle(element, "::after").content,
        ),
      ),
    )
    .toContain("counter(pd-front-page, lower-roman)");
  await expect(preview(page)).toContainText("Chapter 1 Introduction");

  // The proposal has no draft: start one, then come back to the report.
  await page.getByRole("tab", { name: "Proposal" }).click();
  await expect(page.getByRole("heading", { name: "Start a project proposal" })).toBeVisible();
  await expect(page.getByText("carry over from the report")).toBeVisible();
  await page.getByRole("button", { name: "Start writing" }).click();
  await expect(page.getByLabel("Student 1 name")).toHaveValue("Asha Rai");
  await expect(page.getByLabel("Project title")).toHaveValue("Campus Lost and Found");

  await page.getByRole("tab", { name: "Report" }).click();
  await expect(page.getByLabel("Project title")).toHaveValue("Campus Lost and Found");
  await expect(page.getByLabel("Acknowledgement")).toBeVisible();

  // The kind that was open last opens again after a reload.
  await page.reload();
  await expect(page.getByLabel("Acknowledgement")).toBeVisible();
  await expect(page.getByLabel("Project title")).toHaveValue("Campus Lost and Found");
});

test("a tab writing the report doesn't stop another tab saving the proposal", async ({ context }) => {
  const proposal = await context.newPage();
  await proposal.goto("/tools/project-docs");
  await proposal.getByRole("button", { name: "Start writing" }).click();
  await proposal.getByLabel("Project title").fill("Proposal v1");
  await expect(proposal.getByText("Saved in this browser")).toBeVisible();

  const report = await context.newPage();
  await report.goto("/tools/project-docs");
  await report.getByRole("tab", { name: "Report" }).click();
  await report.getByRole("button", { name: "Start writing" }).click();
  await report.getByLabel("Project title").fill("Report v1");
  await expect(report.getByText("Saved in this browser")).toBeVisible();

  await proposal.getByLabel("Project title").fill("Proposal v2");
  await expect(proposal.getByText("Saved in this browser")).toBeVisible();
  await expect(proposal.getByText("Changed in another tab")).toHaveCount(0);

  await report.getByRole("tab", { name: "Proposal" }).click();
  await expect(report.getByLabel("Project title")).toHaveValue("Proposal v2");
});

test("opening a draft file of the other kind asks before replacing that draft", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await page.getByRole("tab", { name: "Report" }).click();
  await page.getByRole("button", { name: "Start writing" }).click();
  await page.getByLabel("Project title").fill("Report One");
  await expect(page.getByText("Saved in this browser")).toBeVisible();
  const [draft] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Draft file" }).click()]);
  const draftPath = (await draft.path())!;
  await page.getByLabel("Project title").fill("Report Two");
  await expect(page.getByText("Saved in this browser")).toBeVisible();

  await page.getByRole("tab", { name: "Proposal" }).click();
  await page.getByRole("button", { name: "Start writing" }).click();
  const fileInput = page.locator('input[type=file][accept*="json"]');

  await fileInput.setInputFiles(draftPath);
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText('Replace your saved report?');
  await expect(dialog).toContainText('"Report Two"');
  await dialog.getByRole("button", { name: "Keep my report" }).click();
  await expect(page.getByRole("tab", { name: "Proposal", selected: true })).toBeVisible();

  await fileInput.setInputFiles(draftPath);
  await page.getByRole("alertdialog").getByRole("button", { name: "Replace it" }).click();
  await expect(page.getByRole("tab", { name: "Report", selected: true })).toBeVisible();
  await expect(page.getByLabel("Project title")).toHaveValue("Report One");
  await page.reload();
  await expect(page.getByLabel("Project title")).toHaveValue("Report One");
});

test("the writer fills the window, and the parts list moves the form and the pages", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/tools/project-docs");
  // No site navigation, sidebar or footer: just the writer's own bar, with a way home.
  await expect(page.getByRole("complementary", { name: "Library" })).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "PaperTrail, home" })).toHaveAttribute("href", "/");

  await page.getByRole("button", { name: "Start writing" }).click();
  await pagesShow(page, "Table of Contents");
  // The page itself never scrolls; the form and the pages scroll on their own.
  expect(await page.evaluate(() => document.scrollingElement!.scrollHeight <= window.innerHeight)).toBe(true);

  const parts = page.getByRole("navigation", { name: "Document parts" });
  const target = page.getByRole("region", { name: /^8 Budget/ });
  await parts.getByRole("button", { name: /^8\s*Budget/ }).click();
  // The section lands at the top of the form, and the list marks it.
  await expect
    .poll(async () => target.evaluate((element) => Math.round(element.getBoundingClientRect().top)), { timeout: 5_000 })
    .toBeLessThan(80);
  await expect(parts.locator('[aria-current="location"]')).toContainText("Budget");
  // The pages show its heading.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const heading = [...document.querySelectorAll(".pd-preview h2")].find((h) => h.textContent?.includes("Budget"));
          const top = heading?.getBoundingClientRect().top ?? -1;
          return top > 0 && top < window.innerHeight;
        }),
      { timeout: 5_000 },
    )
    .toBe(true);
});
