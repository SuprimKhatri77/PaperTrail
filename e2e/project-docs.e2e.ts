import { readFile } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";

import { expect as baseExpect, type Locator, type Page, test } from "@playwright/test";

import { readZip } from "../lib/project-docs/stored-zip";
import { downloadWithCode, enterCode, makeCode, ownVisitor } from "./codes";
import { choose, fromMore, pickFormat, startWriting, toQuestion } from "./start-screen";

test.use(ownVisitor);

/*
 * The project proposal writer (/tools/project-docs): start a draft, fill the
 * cover and a section, see the A4 pages and the contents numbers, keep the
 * draft across a reload, download Word and a draft file, and open it again.
 * Everything runs in the browser; no database.
 */

/*
 * The pages are laid out again (paged.js) after each change, which takes seconds when the other workers keep the CPU
 * busy (Excalidraw especially): 5s isn't enough to wait for them, so this file waits up to 15s.
 */
const expect = baseExpect.configure({ timeout: 15_000 });

const preview = (page: Page) => page.locator(".pd-preview .pagedjs_pages");

/**
 * The Undo button of the toast saying `text`, held open: the pointer rests on the toast, which pauses it (a toast lasts
 * 4s, and checking the pages before pressing Undo can take longer).
 */
async function heldUndo(page: Page, text: string) {
  const toast = page.locator("[data-sonner-toast]").filter({ hasText: text });
  await toast.hover();
  return toast.getByRole("button", { name: "Undo" });
}

/** Pastes into a text box the way the clipboard hands it over: plain text, and the HTML Word or Google Docs adds. */
async function paste(box: Locator, text: string, html?: string) {
  await box.click();
  await box.evaluate(
    (element, [plain, rich]) => {
      const data = new DataTransfer();
      data.setData("text/plain", plain);
      if (rich) data.setData("text/html", rich);
      element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    },
    [text, html ?? ""],
  );
}

/** A downloaded Word file's main text: word/document.xml, inflated. */
async function wordXml(path: string) {
  const entry = readZip(new Uint8Array(await readFile(path))).find((item) => item.name === "word/document.xml")!;
  return (entry.method === 8 ? inflateRawSync(entry.data) : Buffer.from(entry.data)).toString("utf8");
}

/** Waits until the pages show `text` and the preview says it's up to date. */
async function pagesShow(page: Page, text: string) {
  // The first layout of a whole report (20-odd pages) has taken over 20s on a busy CI runner.
  await expect(preview(page)).toContainText(text, { timeout: 30_000 });
  await expect(page.getByText("Up to date")).toBeVisible({ timeout: 30_000 });
}

test("an edit made just before a reload is kept", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await choose(page, "Approved minor project");
  await startWriting(page);
  await expect(page.getByText("Saved in this browser")).toBeVisible();
  await page.getByLabel("Project title").fill("Kept through a quick reload");
  // No waiting for "Saved": the reload comes inside the moment the save waits for.
  await page.reload();
  await expect(page.getByLabel("Project title")).toHaveValue("Kept through a quick reload");
});

test("write a proposal, preview its pages, keep and reopen the draft", async ({ page, browser }) => {
  await page.goto("/tools/project-docs");
  await choose(page, "Approved minor project");
  await startWriting(page);

  await page.getByLabel("Project title").fill("Campus Lost and Found");
  await page.getByLabel("College", { exact: true }).fill("Test College of Technology");
  await page.getByLabel("Student 1 name").fill("Asha Rai");
  await page.getByLabel("PU Reg. No.").fill("2024-1-53-0101");
  await page.getByLabel("Exam Roll No.").fill("24530301");

  const intro = page.getByLabel("Context and Importance text");
  await paste(intro, "**Context:** students lose things on campus.\n- Phones\n- ID cards");
  await expect(intro.locator("strong")).toHaveText("Context:");

  // Cover, contents and body, laid out as A4 pages.
  await pagesShow(page, '"Campus Lost and Found"');
  await expect(preview(page)).toContainText("ASHA RAI");
  await expect(preview(page)).toContainText("[PU Reg.No- 2024-1-53-0101, Exam Roll No. 24530301]");
  await expect(preview(page).locator("h2", { hasText: "1. Introduction" })).toBeVisible();
  await expect(preview(page).locator("h3", { hasText: "1.1 Context and Importance" })).toBeVisible();
  await expect(preview(page).locator("li", { hasText: "ID cards" })).toBeVisible();
  // Contents entries get the body page their heading is on (the body starts at 1).
  await expect(preview(page).locator(".pd-toc a", { hasText: "1. Introduction" })).toHaveAttribute("data-page", "1");
  expect(await preview(page).locator(".pagedjs_page").count()).toBeGreaterThanOrEqual(4);

  // The draft survives a reload (IndexedDB).
  await expect(page.getByText("Saved in this browser")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Project title")).toHaveValue("Campus Lost and Found");

  // Word file.
  const word = await downloadWithCode(page, "Download as Word", await makeCode(browser, "proposal"));
  expect(word.suggestedFilename()).toBe("campus-lost-and-found-proposal.docx");
  const docx = await readFile((await word.path())!);
  expect(docx.subarray(0, 2).toString()).toBe("PK");
  expect(docx.length).toBeGreaterThan(5_000);

  // Draft file out, a new proposal (the college and students stay), then the draft back in.
  const [draft] = await Promise.all([page.waitForEvent("download"), fromMore(page, "Download a draft file")]);
  const draftPath = (await draft.path())!;
  await fromMore(page, /^Start a new/);
  await page.getByRole("button", { name: "Start it" }).click();
  await expect(page.getByLabel("Project title")).toHaveValue("");
  await expect(page.getByLabel("College", { exact: true })).toHaveValue("Test College of Technology");
  await expect(page.getByRole("region", { name: /^2 Aim and Scope/ })).toBeVisible();

  await page.locator('input[type=file][accept*="json"]').setInputFiles(draftPath);
  await expect(page.getByLabel("Project title")).toHaveValue("Campus Lost and Found");
  await expect(page.getByLabel("Context and Importance text")).toContainText("students lose things");
});

test("on a phone a use case diagram's form fits the screen; its table of use cases scrolls on its own", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/tools/project-docs");
  await startWriting(page);
  const form = page.getByRole("region", { name: /Use Case Diagram/ });
  // Four actors, long use case names and an include: the widest the form gets.
  for (const name of ["Receptionist", "Administrator"]) {
    await form.getByRole("button", { name: "Actor", exact: true }).click();
    await form.getByLabel(`Actor ${await form.getByLabel(/^Actor \d+$/).count()}`, { exact: true }).fill(name);
  }
  await form.getByLabel("Use case 1", { exact: true }).fill("Open or close a counter for the morning");
  await form.getByLabel("Use case 2", { exact: true }).fill("Issue a walk-in token at the reception");
  await form.getByRole("button", { name: "Include or extend" }).click();
  await expect(form.getByLabel("Arrow 1: from")).toBeVisible();

  // Nothing in it reaches past the screen (it would push the whole form sideways).
  expect(await form.evaluate((region) => region.scrollWidth <= region.clientWidth)).toBe(true);
  const cases = form.locator("table").first();
  expect(await cases.evaluate((table) => table.parentElement!.scrollWidth > table.parentElement!.clientWidth)).toBe(
    true,
  );
});

test("at every width the top bar fits: the kind, the format and Save as PDF, the rest under More", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await startWriting(page);
  await expect(page.getByLabel("Project title")).toBeVisible();
  const header = page.locator("header");
  for (const width of [1440, 1280, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await header.evaluate((bar) => bar.scrollWidth <= bar.clientWidth), `${width}px`).toBe(true);
    await expect(page.getByRole("button", { name: "Save as PDF" })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "More" })).toBeInViewport({ ratio: 1 });
    for (const name of ["Word", "Write with AI", "Open", "Draft file", "New"]) {
      await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("menuitem")).toHaveText([
    "Write with AI",
    "Download as Word.docx",
    "All your drafts",
    "Open a draft file",
    "Download a draft file",
    "Start a new proposal…",
    "Delete this proposal",
  ]);
  await page.keyboard.press("Escape");
});

test("on a phone the top bar fits the screen: Open, Draft file and New are under More", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/tools/project-docs");
  await startWriting(page);
  await expect(page.getByLabel("Project title")).toBeVisible();
  const header = page.locator("header");
  expect(await header.evaluate((bar) => bar.scrollWidth <= bar.clientWidth)).toBe(true);
  await expect(page.getByRole("button", { name: "Save as PDF" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Open", exact: true })).toBeHidden();
  // Three kinds of document don't fit as tabs: on a phone they're a menu.
  await expect(page.getByRole("tab", { name: "Proposal" })).toBeHidden();
  await page.getByRole("button", { name: "Document: Proposal" }).click();
  await expect(page.getByRole("menuitemradio")).toHaveText(["Proposal", "Report", "Internship report"]);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "More" }).click();
  const [draft] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "Download a draft file" }).click(),
  ]);
  expect(draft.suggestedFilename()).toMatch(/\.json$/);

  await page.getByLabel("Project title").fill("Campus Lost and Found");
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Start a new proposal…" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Start a new proposal?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await dialog.getByRole("button", { name: "Start it" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel("Project title")).toHaveValue("");
});

test("removing a section with writing in it asks first", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await startWriting(page);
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

test("Save as PDF right after typing prints the new text", async ({ page, browser }) => {
  await page.goto("/tools/project-docs");
  await startWriting(page);
  await pagesShow(page, "Table of Contents");
  // Record what would print, and its watermarks, instead of opening the dialog.
  await page.evaluate(() => {
    window.print = () => {
      const host = document.querySelector("#pd-print-host");
      Object.assign(window, {
        printed: host?.textContent ?? "",
        printedMarks: host?.querySelectorAll("[data-pd-mark]").length,
        // The scramble for prints the writer didn't start (paged-preview.tsx) is off for this one.
        printedScrambled: [...document.querySelectorAll("style")].some(
          (style) => style.textContent?.includes("pd-print-guard") && !style.disabled,
        ),
      });
      window.dispatchEvent(new Event("afterprint"));
    };
  });
  // Off the live site the server keeps the watermark; answer as production does for a paid code.
  await page.route("**/api/project-docs/unlock", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ status: response.status(), json: { ...(await response.json()), watermark: false } });
  });
  await page.getByLabel("Project title").fill("Printed Right Away");
  await page.getByRole("button", { name: "Save as PDF" }).click();
  await enterCode(page, await makeCode(browser, "proposal"));
  const printed = () =>
    page.evaluate(() => {
      const { printed, printedMarks, printedScrambled } = window as unknown as {
        printed?: string;
        printedMarks?: number;
        printedScrambled?: boolean;
      };
      return { printed, printedMarks, printedScrambled };
    });
  await expect.poll(async () => (await printed()).printed ?? "").toContain('"Printed Right Away"');
  // The unlocked print went without watermarks; the pages are back in the preview afterwards, watermarked again.
  expect((await printed()).printedMarks).toBe(0);
  expect((await printed()).printedScrambled).toBe(false);
  await expect(preview(page)).toContainText('"Printed Right Away"');
  const pages = await preview(page).locator(".pagedjs_page").count();
  await expect(preview(page).locator("[data-pd-mark]")).toHaveCount(pages);
  // And any later print the writer didn't start is scrambled again.
  expect(
    await page.evaluate(() =>
      [...document.querySelectorAll("style")].some((style) => style.textContent?.includes("pd-print-guard")),
    ),
  ).toBe(true);
});

test("a faked unlock answer, with no pass from the server, doesn't print clean", async ({ page, browser }) => {
  await page.goto("/tools/project-docs");
  await startWriting(page);
  await pagesShow(page, "Table of Contents");
  await page.evaluate(() => {
    window.print = () => Object.assign(window, { printCalled: true });
  });
  // What a script replacing fetch would answer: a download allowed, no watermark, but no signed pass (lib/print-pass).
  await page.route("**/api/project-docs/unlock", (route) =>
    route.fulfill({ status: 200, json: { downloadsLeft: 9, watermark: false } }),
  );
  await page.getByRole("button", { name: "Save as PDF" }).click();
  await enterCode(page, await makeCode(browser, "proposal"));
  await expect(page.getByText("Couldn't confirm this download with the server.")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { printCalled?: boolean }).printCalled ?? false)).toBe(false);
  await expect(page.locator("#pd-print-host")).toHaveCount(0);
});

test("a second tab that saves makes the first one stop saving", async ({ context }) => {
  const first = await context.newPage();
  await first.goto("/tools/project-docs");
  await startWriting(first);
  await first.getByLabel("Project title").fill("From the first tab");
  await expect(first.getByText("Saved in this browser")).toBeVisible();

  const second = await context.newPage();
  // The second tab opens the same draft (a draft's address names it): only a save of that draft makes a tab stale.
  await expect(first).toHaveURL(/\/tools\/project-docs\?draft=[^&]+$/);
  await second.goto(first.url());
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
  await expect(page.getByRole("heading", { name: /^Start with the proposal/ })).toBeVisible();

  await page.getByRole("tab", { name: "Report" }).click();
  await expect(page.getByRole("heading", { name: /^Now the report/ })).toBeVisible();
  await startWriting(page);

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
  await expect(page.getByRole("heading", { name: /^Start with the proposal/ })).toBeVisible();
  await expect(page.getByText("carry over from the report")).toBeVisible();
  await startWriting(page);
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
  await startWriting(proposal);
  await proposal.getByLabel("Project title").fill("Proposal v1");
  await expect(proposal.getByText("Saved in this browser")).toBeVisible();

  const report = await context.newPage();
  await report.goto("/tools/project-docs?kind=report");
  await startWriting(report);
  await report.getByLabel("Project title").fill("Report v1");
  await expect(report.getByText("Saved in this browser")).toBeVisible();

  await proposal.getByLabel("Project title").fill("Proposal v2");
  await expect(proposal.getByText("Saved in this browser")).toBeVisible();
  await expect(proposal.getByText("Changed in another tab")).toHaveCount(0);

  await report.getByRole("tab", { name: "Proposal" }).click();
  await expect(report.getByLabel("Project title")).toHaveValue("Proposal v2");
});

test("opening a draft file of the other kind makes a new draft and keeps the one that was open", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await page.getByRole("tab", { name: "Report" }).click();
  await startWriting(page);
  await page.getByLabel("Project title").fill("Report One");
  await expect(page.getByText("Saved in this browser")).toBeVisible();
  const [draft] = await Promise.all([page.waitForEvent("download"), fromMore(page, "Download a draft file")]);
  const draftPath = (await draft.path())!;
  await page.getByLabel("Project title").fill("Report Two");
  await expect(page.getByText("Saved in this browser")).toBeVisible();

  await page.getByRole("tab", { name: "Proposal" }).click();
  await startWriting(page);
  const fileInput = page.locator('input[type=file][accept*="json"]');

  // No question: the file opens as a new report, and "Report Two" stays.
  await fileInput.setInputFiles(draftPath);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Report", selected: true })).toBeVisible();
  await expect(page.getByLabel("Project title")).toHaveValue("Report One");
  await page.reload();
  await expect(page.getByLabel("Project title")).toHaveValue("Report One");

  await page.getByRole("button", { name: "Drafts" }).click();
  await expect(page.getByRole("heading", { name: "Your drafts" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Report One, report" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Report Two, report" })).toBeVisible();
});

test("the writer fills the window, and the parts list moves the form and the pages", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/tools/project-docs");
  // The start step is an ordinary page: the site's top bar and footer, but no library sidebar.
  await expect(page.getByRole("complementary", { name: "Library" })).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toHaveCount(1);

  await startWriting(page);
  await pagesShow(page, "Table of Contents");
  // Writing, it fills the window: just the writer's own bar, with a way home.
  await expect(page.getByRole("contentinfo")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Hernehoraa, home" })).toHaveAttribute("href", "/");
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
          const heading = [...document.querySelectorAll(".pd-preview h2")].find((h) =>
            h.textContent?.includes("Budget"),
          );
          const top = heading?.getBoundingClientRect().top ?? -1;
          return top > 0 && top < window.innerHeight;
        }),
      { timeout: 5_000 },
    )
    .toBe(true);
});

test("the text boxes keep what Word pastes and join what a PDF broke", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await choose(page, "Approved minor project");
  await startWriting(page);

  // Word's desktop app pastes lists as paragraphs with "mso-list" levels and the marker as text.
  const word = `<p class=MsoNormal><b>Functional Requirements</b></p>
<p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>i.<span>&nbsp;</span></span><b>Login:</b> owners sign in</p>
<p class=MsoListParagraph style='mso-list:l0 level2 lfo1'><span style='mso-list:Ignore'>·<span>&nbsp;</span></span>with <i>email</i></p>
<p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>ii.<span>&nbsp;</span></span>Queues</p>`;
  const analysis = page.getByLabel("Requirement Analysis text");
  await paste(analysis, "ignored when there is HTML", word);
  await expect(analysis.locator("ol[type=i] > li").first()).toContainText("Login: owners sign in");
  await pagesShow(page, "owners sign in");
  await expect(preview(page).locator('li[data-marker="i."] > p strong')).toHaveText("Login:");
  // Nested under it, in the level below (its marker follows the document's list style).
  await expect(preview(page).locator('li[data-marker="i."] li')).toHaveText("with email");
  await expect(preview(page).locator("strong", { hasText: "Functional Requirements" })).toBeVisible();

  // A PDF breaks every printed line; the paste is joined back into one paragraph, with a way back.
  const background = page.getByLabel("Problem Statement text");
  await paste(
    background,
    "Many shops still rely on paper tokens and\nverbal calls, which leads to crowded waiting\nrooms and long idle times for everyone in the\nqueue.",
  );
  await expect(page.getByText("Joined the lines the PDF broke")).toBeVisible();
  await expect(background.locator("p")).toHaveCount(1);
  await page.getByRole("button", { name: "Keep as pasted" }).click();
  await expect(background.locator("p")).toHaveCount(4);

  // Bold from the toolbar, and the outline's "- " starter is a real bullet to type into.
  const objectives = page.getByLabel("Objectives text");
  await objectives.click();
  await page.keyboard.type("Build the queue");
  await expect(objectives.locator("ul > li")).toHaveText("Build the queue");
  await page.keyboard.press("Shift+Home");
  await objectives
    .locator("xpath=ancestor::div[contains(@class,'grid')][1]")
    .getByRole("button", { name: "Bold" })
    .click();
  await expect(objectives.locator("li strong")).toHaveText("Build the queue");
  await pagesShow(page, "Build the queue");
  await expect(preview(page).locator("li strong", { hasText: "Build the queue" })).toBeVisible();
});

test("a report is written in Pokhara University's format, with its emblem on the cover", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await expect(page.getByRole("radio", { name: "Pokhara University" })).toBeChecked();
  await choose(page, "Final project report");
  await startWriting(page);
  const cover = preview(page).locator(".pagedjs_page").first();
  await expect(cover.locator("img.pd-logo")).toHaveAttribute("src", "/project-docs/logos/pu.png", { timeout: 20_000 });
  await expect(cover).toContainText("POKHARA UNIVERSITY");

  // The university comes with the format; only its emblem is on offer.
  await expect(page.getByLabel("University", { exact: true })).toHaveValue("Pokhara University");
  await expect(page.getByLabel("University", { exact: true })).toHaveAttribute("readonly");
  const logos = page.getByRole("group", { name: "Logo on the cover" });
  await expect(logos.getByRole("radio")).toHaveCount(3);
  await expect(logos.getByRole("radio", { name: "Pokhara University" })).toBeChecked();
  await expect(logos.getByText("Tribhuvan University")).toHaveCount(0);
  await expect(page.getByLabel("PU Reg. No.")).toHaveCount(1);

  await logos.getByText("No logo").click();
  await expect(cover.locator("img.pd-logo")).toHaveCount(0, { timeout: 20_000 });
});

test("a report in Tribhuvan University's BCA format: its cover, letters, margin and outline", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await pickFormat(page, "Tribhuvan University", "BCA");
  await expect(page.getByRole("button", { name: "Program: BCA. Change" })).toBeVisible();
  await choose(page, "Final project report");
  // TU has one outline, its guidelines', so the start screen doesn't ask where to start from.
  await expect(page.getByRole("button", { name: "Start writing" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Start from" })).toHaveCount(0);
  await startWriting(page);

  const cover = preview(page).locator(".pagedjs_page").first();
  await expect(cover.locator("img.pd-logo")).toHaveAttribute("src", "/project-docs/logos/tu.png", { timeout: 20_000 });
  await expect(cover).toContainText("TRIBHUVAN UNIVERSITY");
  await expect(cover).toContainText("A PROJECT REPORT");
  await expect(page.getByLabel("TU Reg. No.")).toHaveCount(1);
  await expect(page.getByLabel("College letterhead")).toHaveCount(0);

  await page.getByLabel("Project title").fill("Queue Manager");
  await page.getByLabel("Student 1 name").fill("Sita Rai");
  await page.getByLabel("Head of Department / Coordinator").fill("Ms. Sample Head");
  await page.getByLabel("Supervisor's academic designation").fill("Lecturer");
  await page.getByLabel("Head's academic designation").fill("Associate Professor");
  await expect(cover).toContainText("QUEUE MANAGER", { timeout: 20_000 });
  await pagesShow(page, "Supervisor's Recommendation");
  await expect(preview(page).getByText("SITA RAI entitled", { exact: false }).first()).toBeVisible();
  await expect(preview(page).getByText("Internal Examiner")).toBeVisible();
  await expect(preview(page).getByText("Associate Professor")).toBeVisible();
  await expect(preview(page).getByText("Lecturer")).toHaveCount(2);
  await expect(preview(page).getByText("Student Declaration")).toHaveCount(0);
  await expect(preview(page).getByText("Chapter 3: System Analysis and Design").first()).toBeVisible();

  // The text starts 1.25in from the page's left edge.
  const left = await preview(page)
    .locator(".pagedjs_page")
    .nth(1)
    .evaluate((sheet) => {
      const area = sheet.querySelector(".pagedjs_page_content")!.getBoundingClientRect();
      return (area.left - sheet.getBoundingClientRect().left) / (sheet.getBoundingClientRect().width / 8.27);
    });
  expect(left).toBeCloseTo(1.25, 1);
});

test("a BSc CSIT report starts structured or object-oriented, under the Institute of Science and Technology", async ({
  page,
}) => {
  await page.goto("/tools/project-docs");
  await pickFormat(page, "Tribhuvan University", "BSc CSIT");
  await choose(page, "Final project report");
  const outlines = page.getByRole("group", { name: "Start from" }).getByRole("radio");
  await expect(outlines).toHaveCount(2);
  await choose(page, "Object-oriented analysis and design");
  await startWriting(page);

  const cover = preview(page).locator(".pagedjs_page").first();
  await expect(cover).toContainText("Institute of Science and Technology", { timeout: 20_000 });
  await expect(cover).toContainText("Bachelor of Science in Computer Science and Information Technology (B.Sc. CSIT)");
  await pagesShow(page, "Sequence Diagram");
  await expect(preview(page).getByText("Chapter 4: System Design").first()).toBeVisible();
  await expect(preview(page).getByText("Head / Program Coordinator")).toBeVisible();
});

test("an internship report in Pokhara University's BCA format: its cover, recommendations, weekly log and Word file", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  await page.goto("/tools/project-docs");
  await choose(page, "Internship report");
  // Only Pokhara University's BCA has an internship report so far: one university, and no program question.
  await page.getByRole("button", { name: /^University: PU/ }).click();
  await expect(page.getByRole("group", { name: "University" }).getByRole("radio")).toHaveCount(1);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("group", { name: "What are you writing?" })).toBeVisible();
  await startWriting(page);

  await expect(page.getByRole("tab", { name: "Internship" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Symbol No.")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Add a student" })).toHaveCount(0);
  await expect(page.getByLabel("College letterhead")).toHaveCount(0);
  await expect(page.getByLabel("Head of Department")).toHaveCount(0);
  // Defense slides are made from a report only.
  await page.getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("menuitem", { name: "Make defense slides" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.getByLabel("Role or position").fill("Web Application Backend Developer");
  await page.getByLabel("Organization", { exact: true }).fill("Reyansh Infosys");
  await page.getByLabel("Mentor's name").fill("Mr. Sample Mentor");
  const cover = preview(page).locator(".pagedjs_page").first();
  await expect(cover).toContainText('AN INTERNSHIP REPORT AS "WEB APPLICATION BACKEND DEVELOPER" AT REYANSH INFOSYS', {
    timeout: 20_000,
  });
  await pagesShow(page, "Mentor's Recommendation");
  await expect(preview(page).getByText("Supervisor Recommendation").first()).toBeVisible();
  await expect(preview(page).getByText("Mr. Sample Mentor").first()).toBeVisible();
  await expect(preview(page).getByText("Chapter 2: Organization Details and Literature Review").first()).toBeVisible();
  await expect(
    preview(page)
      .getByText(/^Table 1:/)
      .first(),
  ).toBeVisible();
  const week = preview(page)
    .locator(".pagedjs_page")
    .filter({ hasText: "Week 1" })
    .filter({ hasText: "Responsibilities:" });
  await expect(week.first()).toBeVisible();

  // The format menu offers only the formats with an internship report.
  await page.getByRole("button", { name: /^Format: PU · BCA/ }).click();
  await expect(page.getByRole("menuitem", { name: /Pokhara University/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /Tribhuvan University/ })).toHaveCount(0);
  await page.getByRole("menuitem", { name: /Pokhara University/ }).click();
  await expect(page.getByRole("menuitemradio")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  const word = await downloadWithCode(page, "Download as Word", await makeCode(browser, "internship"));
  const xml = await wordXml((await word.path())!);
  expect(xml).toContain("AN INTERNSHIP REPORT AS &quot;WEB APPLICATION BACKEND DEVELOPER&quot; AT REYANSH INFOSYS");
  expect(xml).toContain("Table 1:");

  await expect(page.getByText("Saved in this browser")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("tab", { name: "Internship" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Role or position")).toHaveValue("Web Application Backend Developer");

  // The report has no draft yet, so its tab opens the start screen; the Internship tab comes back to this one.
  await page.getByRole("tab", { name: "Report" }).click();
  await expect(page.getByRole("heading", { name: "Kun university?" })).toBeVisible();
  await page.getByRole("tab", { name: "Internship" }).click();
  await expect(page.getByLabel("Role or position")).toHaveValue("Web Application Backend Developer");
});

test("a link picks the format; the format menu switches it, keeping what was typed, and Undo goes back", async ({
  page,
}) => {
  await page.goto("/tools/project-docs?format=pu-bcsit&kind=report");
  await expect((await toQuestion(page, "Program")).getByRole("radio", { name: "BCSIT" })).toBeChecked();
  await expect(
    (await toQuestion(page, "What are you writing?")).getByRole("radio", { name: "Final project report" }),
  ).toBeChecked();
  await startWriting(page);

  const cover = preview(page).locator(".pagedjs_page").first();
  await expect(cover).toContainText("Bachelor of Computer System and Information Technology (BCSIT)", {
    timeout: 20_000,
  });
  await page.getByLabel("Project title").fill("Queue Manager");

  // University, then its program, in a menu under the format button; picking one switches straight away.
  await page.getByRole("button", { name: /^Format: PU · BCSIT/ }).click();
  await page.getByRole("menuitem", { name: /Tribhuvan University/ }).click();
  await page.getByRole("menuitemradio", { name: /BSc CSIT/ }).click();

  await expect(page.getByRole("button", { name: /^Format: TU · BSc CSIT/ })).toBeVisible();
  await expect(cover).toContainText("Institute of Science and Technology", { timeout: 20_000 });
  await expect(cover).toContainText("QUEUE MANAGER");
  await expect(cover.locator("img.pd-logo")).toHaveAttribute("src", "/project-docs/logos/tu.png");
  await pagesShow(page, "Supervisor's Recommendation");

  // Undo goes back (the text boxes have Undo buttons too: this one is the toast's).
  await page.getByRole("button", { name: /^Format: TU · BSc CSIT/ }).click();
  await page.getByRole("menuitem", { name: /Pokhara University/ }).click();
  await page.getByRole("menuitemradio", { name: /^BCA/ }).click();
  await expect(page.getByRole("button", { name: /^Format: PU · BCA/ })).toBeVisible();
  await page.locator("[data-sonner-toast]", { hasText: "PU · BCA" }).getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: /^Format: TU · BSc CSIT/ })).toBeVisible();
  await expect(cover).toContainText("Institute of Science and Technology", { timeout: 20_000 });
  // Saved a moment after the change: wait, so the link below finds the draft in TU's format.
  await expect(page.getByText("Saved in this browser")).toBeVisible();

  // A link to another format doesn't replace the draft: it offers to switch it.
  await page.goto("/tools/project-docs?format=pu&kind=report");
  await expect(page).toHaveURL(/\/tools\/project-docs\?draft=[^&]+$/);
  await page.getByRole("button", { name: "Switch to PU · BCA" }).click();
  await expect(page.getByRole("button", { name: /^Format: PU · BCA/ })).toBeVisible();
  await expect(page.getByLabel("Project title")).toHaveValue("Queue Manager");
});

test("a heading never ends a page on its own; it moves over with its text", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await startWriting(page);
  const words =
    "Queue management in small shops relies on paper tokens and verbal calls that customers often miss while waiting".split(
      " ",
    );
  const filler = (count: number) =>
    Array.from({ length: count }, (_, index) => words[index % words.length]).join(" ") + ".";
  await paste(page.getByLabel("Aim and Scope text"), filler(120));
  // Long enough that, without the rule, "4. Study of Previous Systems" fits as page 5's last line and nothing under it does.
  await paste(page.getByLabel("Introduction text"), filler(646));
  await pagesShow(page, "Study of Previous Systems");

  const lonely = await preview(page).evaluate((pages) => {
    const printed = (sheet: Element) =>
      [...sheet.querySelectorAll(".pagedjs_page_content :is(h2, h3, h4, p, li, figure, table)")].filter((element) =>
        element.textContent?.trim(),
      );
    const all = [...pages.querySelectorAll(".pagedjs_page")];
    return all.slice(0, -1).flatMap((sheet, index) => {
      const last = printed(sheet).at(-1);
      // An empty section's heading before a part that starts its own page (References) has no text to keep.
      const next = printed(all[index + 1])[0];
      if (next?.matches(".pd-new-page, .pd-chapter")) return [];
      return last && /^H[2-4]$/.test(last.tagName) ? [`page ${index + 1}: ${last.textContent?.trim()}`] : [];
    });
  });
  expect(lonely).toEqual([]);
  await expect(
    preview(page)
      .locator(".pagedjs_page")
      .filter({ has: page.getByRole("heading", { name: "4. Study of Previous Systems" }) }),
  ).toHaveCount(1);
});

test("dragging a figure's corner in the pages resizes it", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await choose(page, "Approved minor project");
  await startWriting(page);

  // A figure with an image (drawn here, so there is no file to keep).
  await page.getByRole("button", { name: "Figure", exact: true }).first().click();
  const png = Buffer.from(
    await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 500;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#4a7";
      context.fillRect(0, 0, 800, 500);
      return canvas.toDataURL("image/png").split(",")[1];
    }),
    "base64",
  );
  await page
    .locator('input[type=file][accept*="gif"]')
    .first()
    .setInputFiles({ name: "figure.png", mimeType: "image/png", buffer: png });
  const image = preview(page).locator(".pd-figure img").first();
  await expect(image).toBeVisible({ timeout: 20_000 });
  const width = page.getByText("% of the text width").first();
  await expect(width).toHaveText("70% of the text width");
  await expect(page.getByText("Up to date")).toBeVisible();

  // Click the image, then pull the bottom-right handle inwards.
  await image.scrollIntoViewIfNeeded();
  await image.click();
  const handle = page.locator('[data-figure-resize] [data-handle="se"]');
  await expect(handle).toBeVisible();
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 40, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(width).not.toHaveText("70% of the text width");
  expect(Number.parseInt((await width.textContent())!)).toBeLessThan(70);

  // Esc lets go of the figure.
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-figure-resize]")).toHaveCount(0);
});

test("every list follows one list style; the Objectives can have their own", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await startWriting(page);
  const intro = page.getByLabel("Introduction text");
  // Typed as numbers, then bullets: the first list sets the style, and touching lists are one list.
  await paste(intro, "We will build:\n1. A queue\n2. Notifications\n- Reports");
  await paste(page.getByLabel("Objectives text"), "- Cut waiting time\n- Keep records");
  await pagesShow(page, "Keep records");
  await expect(intro.locator(":scope > ol > li")).toHaveCount(3);
  await expect(preview(page).locator("li", { hasText: "Reports" })).toHaveAttribute("data-marker", "3.");
  await expect(preview(page).locator("li", { hasText: "Keep records" })).toHaveAttribute("data-marker", "2.");

  // Roman numerals for the whole document, from any box's menu.
  await page.getByRole("button", { name: "List style: Numbers" }).first().click();
  await page.getByRole("menuitem", { name: /Roman numerals/ }).click();
  await expect(preview(page).locator("li", { hasText: "Reports" })).toHaveAttribute("data-marker", "iii.", {
    timeout: 20_000,
  });
  await expect(preview(page).locator("li", { hasText: "Keep records" })).toHaveAttribute("data-marker", "ii.");

  // Bullets for the Objectives only (filled in, it folded when the student left it for the menu above: open it).
  await page.getByRole("button", { name: "Expand 3 Objectives" }).click();
  await page.getByRole("button", { name: /^List style for the Objectives/ }).click();
  await page.getByRole("menuitem", { name: /Bullets/ }).click();
  await expect(preview(page).locator("li", { hasText: "Keep records" })).toHaveAttribute("data-marker", "•", {
    timeout: 20_000,
  });
  await expect(preview(page).locator("li", { hasText: "Reports" })).toHaveAttribute("data-marker", "iii.");
});

test("the sidebar has the theme switcher, and D flips light and dark except while typing", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/tools/project-docs");
  await startWriting(page);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.getByRole("navigation", { name: "Document parts" }).click();

  await page.keyboard.press("d");
  await expect(html).toHaveAttribute("data-theme", "dark");
  const theme = page.getByRole("radiogroup", { name: "Theme" });
  await expect(theme.getByRole("radio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");

  // Typing a "d" writes it; the theme stays.
  await page.getByLabel("Project title").fill("");
  await page.getByLabel("Project title").pressSequentially("Dd");
  await expect(page.getByLabel("Project title")).toHaveValue("Dd");
  await expect(html).toHaveAttribute("data-theme", "dark");

  await theme.getByRole("radio", { name: "Light" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
});

test("a figure's image comes out with Remove image or with Delete in the pages, and Undo puts it back", async ({
  page,
}) => {
  await page.goto("/tools/project-docs");
  await choose(page, "Approved minor project");
  await startWriting(page);
  await page.getByRole("button", { name: "Figure", exact: true }).first().click();
  const png = Buffer.from(
    await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 400;
      canvas.height = 250;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#4a7";
      context.fillRect(0, 0, 400, 250);
      return canvas.toDataURL("image/png").split(",")[1];
    }),
    "base64",
  );
  const file = page.locator('input[type=file][accept*="gif"]').first();
  await file.setInputFiles({ name: "figure.png", mimeType: "image/png", buffer: png });
  const image = preview(page).locator(".pd-figure img").first();
  await expect(image).toBeVisible({ timeout: 20_000 });

  // From the form; the figure and its caption stay.
  await page.getByRole("button", { name: "Remove image" }).click();
  const undoRemove = await heldUndo(page, "Image removed");
  await expect(image).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Remove image" })).toHaveCount(0);
  await expect(page.getByText("Choose image").first()).toBeVisible();
  await undoRemove.click();
  await expect(image).toBeVisible({ timeout: 20_000 });

  // From the pages: click it, then Delete.
  await expect(page.getByText("Up to date")).toBeVisible();
  await image.scrollIntoViewIfNeeded();
  await image.click();
  await expect(page.locator("[data-figure-resize]")).toBeVisible();
  await page.keyboard.press("Delete");
  await expect(image).toHaveCount(0, { timeout: 20_000 });
  await expect(page.locator("[data-figure-resize]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove image" })).toHaveCount(0);
});

test("a table column's remove button shows over the column being written in, and removes only that column", async ({
  page,
}) => {
  await page.goto("/tools/project-docs");
  await choose(page, "Approved minor project");
  await startWriting(page);
  await page.getByRole("button", { name: "Table", exact: true }).first().click();
  await page.getByRole("button", { name: "Column", exact: true }).click();
  const before = await page.getByLabel(/^Row 1, column \d+ \(heading\)$/).count();
  const last = page.getByLabel(`Row 1, column ${before} (heading)`);
  const remove = page.getByRole("button", { name: `Remove column ${before}` });

  // Hidden until the column is in use: the cursor in one of its cells shows it.
  await expect(remove).toHaveCSS("opacity", "0");
  await last.click();
  await expect(remove).toHaveCSS("opacity", "1");
  await expect(page.getByRole("button", { name: "Remove column 1" })).toHaveCSS("opacity", "0");

  const rows = await page.getByLabel(/^Row \d+, column 1/).count();
  await remove.click();
  await expect(page.getByLabel(/^Row 1, column \d+ \(heading\)$/)).toHaveCount(before - 1);
  await expect(page.getByLabel(/^Row \d+, column 1/)).toHaveCount(rows);
});

test("the Gantt chart is a figure the student edits: tasks, steps and weeks, drawn in the pages", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await choose(page, "Approved minor project");
  await startWriting(page);
  const chart = preview(page).locator(".pd-gantt-figure").first();
  await expect(chart).toContainText("Requirement Analysis", { timeout: 20_000 });

  // Rename the first task, give it a new step over weeks 2 to 3; the task now spans weeks 1 to 3.
  await page.getByLabel("Task 1", { exact: true }).first().fill("Planning");
  await page.getByRole("button", { name: "Add a step to Planning" }).first().click();
  await page.getByLabel("Step 4", { exact: true }).first().fill("Scope review");
  await page.getByLabel("To week (Scope review)").first().selectOption("3");
  await page.getByLabel("From week (Scope review)").first().selectOption("2");
  await expect(page.getByLabel("To week (Planning)").first()).toHaveValue("3");
  await expect(page.getByLabel("To week (Planning)").first()).toBeDisabled();
  await expect(chart).toContainText("Scope review", { timeout: 20_000 });
  const bars = (name: string) =>
    chart
      .locator("tr", { hasText: name })
      .first()
      .locator("td")
      .evaluateAll((cells) =>
        cells
          .slice(1)
          .map((cell) => (cell.classList.contains("pd-bar") ? 1 : 0))
          .join(""),
      );
  await expect.poll(() => bars("Planning")).toBe("111000000000");
  await expect.poll(() => bars("Scope review")).toBe("011000000000");

  // Back to a picture, and Undo brings the chart back as it was. (The use case diagram has the same button.)
  const toPicture = page
    .locator("div")
    .filter({ has: page.getByLabel("Task 1", { exact: true }) })
    .filter({ has: page.getByRole("button", { name: "Use a picture instead" }) })
    .last()
    .getByRole("button", { name: "Use a picture instead" });
  await toPicture.click();
  const undoPicture = await heldUndo(page, "Gantt chart removed");
  await expect(chart).toHaveCount(0, { timeout: 20_000 });
  await undoPicture.click();
  await expect(preview(page).locator(".pd-gantt-figure").first()).toContainText("Scope review", { timeout: 20_000 });

  // With a chart in the document, other figures and "Add" don't offer one.
  const makeChart = page.getByRole("button", { name: "Make a Gantt chart" });
  const addChart = page.getByRole("button", { name: "Gantt chart", exact: true });
  await expect(makeChart).toHaveCount(0);
  await expect(addChart).toHaveCount(0);

  // Without one, the empty "Gantt Chart" figure offers it again, and so does "Add".
  await toPicture.click();
  await expect(preview(page).locator(".pd-gantt-figure")).toHaveCount(0, { timeout: 20_000 });
  await expect(makeChart).toHaveCount(1);
  await expect(addChart.first()).toBeVisible();
  await makeChart.click();
  await expect(preview(page).locator(".pd-gantt-figure")).toHaveCount(1, { timeout: 20_000 });
  await expect(addChart).toHaveCount(0);
});

test("a Gantt chart's names can be renamed right in the pages, and its bars recoloured", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await choose(page, "Approved minor project");
  await startWriting(page);
  const chart = preview(page).locator(".pd-gantt-figure").first();
  await expect(chart).toContainText("Feasibility study", { timeout: 20_000 });
  await expect(page.getByText("Up to date")).toBeVisible();

  // Click the name in the pages, type, Enter: the form has it, and so do the pages.
  await chart.locator(".pd-gantt-name", { hasText: "Feasibility study" }).click();
  const rename = page.locator("[data-gantt-rename]");
  await expect(rename).toBeFocused();
  await rename.fill("Market study");
  await rename.press("Enter");
  await expect(rename).toHaveCount(0);
  await expect(page.getByLabel("Step 3", { exact: true }).first()).toHaveValue("Market study");
  await pagesShow(page, "Market study");

  // Esc leaves it as it was.
  await chart.locator(".pd-gantt-name", { hasText: "Market study" }).click();
  await page.locator("[data-gantt-rename]").fill("Nope");
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Step 3", { exact: true }).first()).toHaveValue("Market study");

  // Every bar blue, then one task green: its steps a lighter green.
  const fills = (name: string) =>
    chart
      .locator("tr", { hasText: name })
      .first()
      .locator("td.pd-bar")
      .evaluateAll((cells) => [...new Set(cells.map((cell) => getComputedStyle(cell).backgroundColor))]);
  await page.getByRole("button", { name: "All bars blue" }).click();
  await expect.poll(() => fills("Documentation")).toEqual(["rgb(47, 85, 151)"]);
  await page.getByRole("button", { name: /^Colour of Testing/ }).click();
  await page.getByRole("button", { name: "Green for Testing" }).click();
  await expect.poll(() => fills("Testing")).toEqual(["rgb(84, 130, 53)"]);
  await expect.poll(() => fills("Unit testing")).toEqual(["rgb(169, 209, 142)"]);
  await expect(page.getByRole("button", { name: "All bars blue" })).toHaveAttribute("aria-pressed", "false");
});

test("a use case diagram is filled in as lists, drawn in the pages, and goes to Word as a picture", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/tools/project-docs");
  await startWriting(page);
  await page.getByLabel("Project title").fill("Online Library Management System");
  const form = page.getByRole("region", { name: /Use Case Diagram/ });
  const drawn = preview(page).locator(".pd-diagram-figure").first();
  // The box takes the project's title until the system has a name of its own.
  await expect(drawn.locator("svg")).toContainText("Online Library Management System", { timeout: 20_000 });

  await form.getByLabel("Actor 1", { exact: true }).fill("Member");
  await form.getByRole("button", { name: "Use case", exact: true }).click();
  await form.getByLabel("Use case 6", { exact: true }).fill("Borrow book");
  await form.getByLabel("Member uses Borrow book").check();
  await form.getByRole("button", { name: "Include or extend" }).click();
  await form.getByLabel("Arrow 1: from").selectOption({ label: "Borrow book" });
  await form.getByLabel("Arrow 1: to").selectOption({ label: "Log in" });
  await expect(drawn.locator("svg")).toContainText("Borrow book");
  await expect(drawn.locator("svg")).toContainText("Member");
  await expect(drawn.locator("svg")).toContainText("«include»");
  await expect(drawn).toContainText("Use Case Diagram");

  // Removing an actor can be undone.
  await form.getByRole("button", { name: "Remove Member" }).click({ force: true });
  const undoRemove = await heldUndo(page, "Member removed");
  await expect(drawn.locator("svg")).not.toContainText("Member");
  await undoRemove.click();
  await expect(drawn.locator("svg")).toContainText("Member");

  // Word gets the drawing as SVG, with a PNG the browser drew for readers without SVG.
  const word = await downloadWithCode(page, "Download as Word", await makeCode(browser, "proposal"));
  const docx = (await readFile((await word.path())!)).toString("latin1");
  expect(docx).toMatch(/word\/media\/[^/]+\.svg/);
  expect(docx).toMatch(/word\/media\/[^/]+\.png/);

  // A picture instead, and back.
  await form.getByRole("button", { name: "Use a picture instead" }).click();
  const undoPicture = await heldUndo(page, "Use case diagram removed");
  await expect(preview(page)).toContainText("[Image for Figure 7.2 goes here]");
  await undoPicture.click();
  await expect(drawn.locator("svg")).toContainText("Borrow book");
});

test("a drawn diagram gets smaller by its Size or by dragging it in the pages, and a Gantt chart's text by its size", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/tools/project-docs");
  await startWriting(page);
  const form = page.getByRole("region", { name: /Use Case Diagram/ });
  const drawn = preview(page).locator(".pd-diagram-figure").first();
  const svg = drawn.locator("svg");
  await expect(svg).toBeVisible({ timeout: 20_000 });
  const fullWidth = Number(await svg.getAttribute("width"));

  // The Size slider: half its full size.
  const size = form.getByRole("slider", { name: /Size/ });
  await size.fill("50");
  await expect(form.getByText("50% of its full size")).toBeVisible();
  await expect(drawn).toHaveAttribute("data-percent", "50", { timeout: 20_000 });
  expect(Number(await svg.getAttribute("width"))).toBe(Math.round(fullWidth / 2));

  // Dragged out in the pages, as a picture is: the slider follows.
  await expect(page.getByText("Up to date")).toBeVisible();
  await svg.scrollIntoViewIfNeeded();
  await svg.click({ position: { x: 4, y: 4 } });
  const handle = page.locator('[data-figure-resize] [data-handle="se"]');
  await expect(handle).toBeVisible();
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(form.getByText("50% of its full size")).toHaveCount(0);
  expect(Number(await size.inputValue())).toBeGreaterThan(50);
  // Delete takes a picture out, never a diagram.
  await page.keyboard.press("Delete");
  await expect(drawn.locator("svg")).toBeVisible();
  await page.keyboard.press("Escape");

  // A Gantt chart's text, smaller.
  const gantt = page.getByRole("region", { name: /Timeline/ });
  await gantt.getByRole("combobox", { name: "Text size" }).selectOption("8");
  await expect(preview(page).locator("table.pd-gantt")).toHaveAttribute("style", "font-size:8pt", { timeout: 20_000 });
});

test("a use case diagram opens on a canvas to change freely, and the drawing goes to the pages and Word", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/tools/project-docs");
  await startWriting(page);
  await page.getByLabel("Project title").fill("Online Library Management System");
  const form = page.getByRole("region", { name: /Use Case Diagram/ });
  const drawn = preview(page).locator(".pd-diagram-figure").first();
  await expect(drawn.locator("svg")).toContainText("Online Library Management System", { timeout: 20_000 });

  // The canvas opens with the lists' diagram on it.
  const canvas = page.getByRole("dialog", { name: "Figure 7.2 Use Case Diagram: canvas" });
  await form.getByRole("button", { name: "Edit on canvas" }).click();
  await expect(canvas.locator("canvas").first()).toBeVisible({ timeout: 30_000 });

  await page.waitForTimeout(1000);

  // Draw a box: leaving now asks first, and leaving keeps the diagram as it was.
  await canvas.getByTitle(/^Rectangle/).click();
  await page.mouse.move(1200, 780);
  await page.mouse.down();
  await page.mouse.move(1320, 860, { steps: 5 });
  await page.mouse.up();
  await canvas.getByRole("button", { name: "Cancel" }).click();
  await canvas.getByRole("button", { name: "Leave" }).click();
  await expect(canvas).toHaveCount(0);
  await expect(drawn.locator("svg")).toBeVisible();

  // Nothing changed: Cancel closes at once.
  await form.getByRole("button", { name: "Edit on canvas" }).click();
  await expect(canvas.locator("canvas").first()).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1000);
  // The page behind is out of reach while the canvas is open: Tab goes round the canvas only.
  expect(await page.getByLabel("Project title").evaluate((field) => field.closest("[inert]") !== null)).toBe(true);
  await canvas.getByRole("button", { name: "Cancel" }).focus();
  for (let tab = 0; tab < 30; tab++) {
    await page.keyboard.press("Tab");
    const inCanvas = await page.evaluate(
      () => document.activeElement === document.body || !!document.activeElement?.closest('[role="dialog"]'),
    );
    expect(inCanvas, `Tab ${tab + 1} left the canvas`).toBe(true);
  }
  await canvas.getByRole("button", { name: "Cancel" }).click();
  await expect(canvas).toHaveCount(0);
  // Back on the button that opened it, and the page is in reach again.
  await expect(form.getByRole("button", { name: "Edit on canvas" })).toBeFocused();
  expect(await page.getByLabel("Project title").evaluate((field) => field.closest("[inert]") !== null)).toBe(false);

  // Done puts the canvas's drawing in the pages, as an image; the lists give way to it.
  await form.getByRole("button", { name: "Edit on canvas" }).click();
  await expect(canvas.locator("canvas").first()).toBeVisible({ timeout: 30_000 });
  await canvas.getByRole("button", { name: "Done" }).click();
  await expect(canvas).toHaveCount(0);
  await expect(drawn.locator("img")).toHaveAttribute("src", /^data:image\/svg\+xml/);
  await expect(drawn.locator("svg")).toHaveCount(0);
  await expect(form.getByLabel("Actor 1", { exact: true })).toHaveCount(0);
  await expect(form).toContainText("Drawn on the canvas");
  // It can be sized in the pages, but not deleted there: it isn't a picture.
  await drawn.locator("img").click();
  await expect(page.locator("[data-figure-resize]")).toContainText("100%");
  await page.keyboard.press("Delete");
  await expect(drawn.locator("img")).toBeVisible();
  await page.keyboard.press("Escape");

  // Word gets it as a picture.
  const word = await downloadWithCode(page, "Download as Word", await makeCode(browser, "proposal"));
  const docx = (await readFile((await word.path())!)).toString("latin1");
  expect(docx).toMatch(/word\/media\/[^/]+\.png/);
  expect(docx).not.toMatch(/word\/media\/[^/]+\.svg/);

  // Starting again from the lists brings them back, and Undo the drawing.
  await form.getByRole("button", { name: "Start again from the lists" }).click();
  const undoAgain = await heldUndo(page, "Canvas drawing removed");
  await expect(drawn.locator("svg")).toContainText("Online Library Management System");
  await expect(form.getByLabel("Actor 1", { exact: true })).toBeVisible();
  await undoAgain.click();
  await expect(drawn.locator("img")).toBeVisible();
});

test("a data flow diagram starts on the canvas as a context diagram, and Done makes it the figure", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/tools/project-docs");
  await startWriting(page);
  await page.getByLabel("Project title").fill("Online Library Management System");
  const form = page.getByRole("region", { name: /Data Flow Diagram/ }).first();
  const figure = preview(page).locator("figure").filter({ hasText: "Figure 7.3" });
  await expect(figure).toContainText("[Image for Figure 7.3 goes here]", { timeout: 20_000 });

  // Leaving the canvas untouched keeps the figure a picture to add.
  const canvas = page.getByRole("dialog", { name: "Figure 7.3 Data Flow Diagram: canvas" });
  await form.getByRole("button", { name: "Draw a data flow diagram" }).click();
  await expect(canvas.locator("canvas").first()).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1000);
  await canvas.getByRole("button", { name: "Cancel" }).click();
  await expect(canvas).toHaveCount(0);
  await expect(figure).toContainText("[Image for Figure 7.3 goes here]");

  // Done makes the starter the figure, in the pages as an image.
  await form.getByRole("button", { name: "Draw a data flow diagram" }).click();
  await expect(canvas.locator("canvas").first()).toBeVisible({ timeout: 30_000 });
  await canvas.getByRole("button", { name: "Done" }).click();
  await expect(canvas).toHaveCount(0);
  await expect(figure.locator("img")).toHaveAttribute("src", /^data:image\/svg\+xml/);
  await expect(form).toContainText("Drawn on the canvas");
  await expect(form.getByRole("button", { name: "Edit on canvas" })).toBeVisible();

  // A picture instead, and back.
  await form.getByRole("button", { name: "Use a picture instead" }).click();
  const undoPicture = await heldUndo(page, "Data flow diagram removed");
  await expect(figure).toContainText("[Image for Figure 7.3 goes here]");
  await undoPicture.click();
  await expect(figure.locator("img")).toBeVisible();
});

test("the canvas switches a figure to another diagram: Undo goes back, and Done makes the figure it", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/tools/project-docs");
  await startWriting(page);
  const form = page.getByRole("region", { name: /Use Case Diagram/ });
  const caption = form.getByLabel("Caption (Figure 7.2)");
  await expect(caption).toHaveValue("Use Case Diagram");

  const canvas = page.getByRole("dialog", { name: /canvas$/ });
  await form.getByRole("button", { name: "Edit on canvas" }).click();
  await expect(canvas.locator("canvas").first()).toBeVisible({ timeout: 30_000 });
  const menu = canvas.getByRole("button", { name: /^Diagram:/ });
  await expect(menu).toHaveText(/Use case/);
  await expect(menu).toBeEnabled({ timeout: 20_000 });

  // Switching starts the drawing over; the toast's Undo brings the use case diagram back.
  await menu.click();
  await page.getByRole("menuitemradio", { name: "ER diagram" }).click();
  await expect(menu).toHaveText(/ER/);
  await page
    .locator("[data-sonner-toast]")
    .filter({ hasText: "Started over as: ER diagram" })
    .getByRole("button", { name: "Undo" })
    .click();
  await expect(menu).toHaveText(/Use case/);

  // The canvas's own undo and redo take the menu with them.
  await menu.click();
  await page.getByRole("menuitemradio", { name: "State diagram" }).click();
  await expect(menu).toHaveText(/State/);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(menu).toHaveText(/Use case/);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(menu).toHaveText(/State/);

  // Done as an ER diagram: the figure becomes one, its caption follows, and the canvas's toast goes with it.
  await menu.click();
  await page.getByRole("menuitemradio", { name: "ER diagram" }).click();
  await canvas.getByRole("button", { name: "Done" }).click();
  await expect(canvas).toHaveCount(0);
  const undoSwitch = await heldUndo(page, "Figure 7.2 is now an ER diagram");
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Started over" })).toHaveCount(0);
  await expect(caption).toHaveValue("Entity Relationship Diagram");
  await expect(form).toContainText("Drawn on the canvas");
  const figure = preview(page).locator("figure").filter({ hasText: "Figure 7.2" });
  await expect(figure.locator("img")).toHaveAttribute("src", /^data:image\/svg\+xml/, { timeout: 20_000 });
  expect(decodeURIComponent((await figure.locator("img").getAttribute("src"))!)).toContain("Has");

  // Undo puts the use case diagram back, lists and all.
  await undoSwitch.click();
  await expect(caption).toHaveValue("Use Case Diagram");
  await expect(form.getByText("Actors: who uses the system")).toBeVisible();
});

test("class and ER diagrams start on the canvas from the use case diagram's actors", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/tools/project-docs");
  await startWriting(page);
  for (const [section, link, number, kind] of [
    [/Class Diagram/, "Draw a class diagram", "7.4", "Class diagram"],
    [/^[0-9.]* *ER Diagram/, "Draw an ER diagram", "7.1", "ER diagram"],
  ] as const) {
    const form = page.getByRole("region", { name: section }).first();
    const figure = preview(page)
      .locator("figure")
      .filter({ hasText: `Figure ${number}` });
    await expect(figure).toContainText(`[Image for Figure ${number} goes here]`, { timeout: 20_000 });
    await form.getByRole("button", { name: link }).click();
    const canvas = page.getByRole("dialog", { name: /canvas/ });
    await expect(canvas.locator("canvas").first()).toBeVisible({ timeout: 30_000 });
    await canvas.getByRole("button", { name: "Done" }).click();
    await expect(canvas).toHaveCount(0);
    await expect(figure.locator("img")).toHaveAttribute("src", /^data:image\/svg\+xml/);
    // The starter's boxes are the default use case diagram's actors.
    const svg = decodeURIComponent((await figure.locator("img").getAttribute("src"))!);
    expect(svg).toContain("Admin");
    expect(svg).toContain("User");
    await expect(form).toContainText("Drawn on the canvas");
    await form.getByRole("button", { name: "Use a picture instead" }).click();
    await expect(figure).toContainText(`[Image for Figure ${number} goes here]`);
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: `${kind} removed` })).toBeVisible();
  }
});

test("a report's System Architecture starts on the canvas, whose Library holds the diagrams' shapes", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/tools/project-docs");
  await choose(page, "Final project report");
  await startWriting(page);
  const figure = preview(page).locator("figure").filter({ hasText: "System Architecture" }).first();
  await expect(figure).toContainText("goes here]", { timeout: 20_000 });
  await page.getByRole("button", { name: "Draw the system architecture" }).click();
  const canvas = page.getByRole("dialog", { name: /canvas/ });
  await expect(canvas.locator("canvas").first()).toBeVisible({ timeout: 30_000 });

  // The Library has our shapes, not a link out to libraries the canvas can't take in.
  await canvas.getByTitle("Library").click();
  await expect(canvas.locator(".library-unit").first()).toBeVisible({ timeout: 20_000 });
  expect(await canvas.locator(".library-unit").count()).toBeGreaterThanOrEqual(40);
  await expect(canvas.getByRole("link", { name: "Browse libraries" })).toBeHidden();

  await canvas.getByRole("button", { name: "Done" }).click();
  await expect(canvas).toHaveCount(0);
  await expect(figure.locator("img")).toHaveAttribute("src", /^data:image\/svg\+xml/, { timeout: 20_000 });
  const svg = decodeURIComponent((await figure.locator("img").getAttribute("src"))!);
  for (const text of ["Application Server", "Authentication", "Database", "HTTPS"]) expect(svg).toContain(text);
});

test("an object-oriented report's UML diagrams start on the canvas, from the use case diagram's main actor", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/tools/project-docs");
  await pickFormat(page, "Tribhuvan University", "BSc CSIT");
  await choose(page, "Final project report");
  await choose(page, "Object-oriented analysis and design");
  await startWriting(page);
  await expect(preview(page)).toContainText("Sequence Diagram", { timeout: 20_000 });
  for (const [caption, link, shows] of [
    ["Sequence Diagram", "Draw a sequence diagram", ":Database"],
    ["Activity Diagram", "Draw an activity diagram", "Log out"],
    ["State Diagram", "Draw a state diagram", "Rejected"],
    ["Component Diagram", "Draw a component diagram", "Application Server"],
    ["Deployment Diagram", "Draw a deployment diagram", "TCP/IP"],
  ] as const) {
    const figure = preview(page).locator("figure").filter({ hasText: caption }).first();
    await expect(figure).toContainText("goes here]");
    await page.getByRole("button", { name: link }).click();
    const canvas = page.getByRole("dialog", { name: /canvas/ });
    await expect(canvas.locator("canvas").first()).toBeVisible({ timeout: 30_000 });
    await canvas.getByRole("button", { name: "Done" }).click();
    await expect(canvas).toHaveCount(0);
    await expect(figure.locator("img")).toHaveAttribute("src", /^data:image\/svg\+xml/, { timeout: 20_000 });
    expect(decodeURIComponent((await figure.locator("img").getAttribute("src"))!)).toContain(shows);
  }
});

test("the parts list slides shut and open, remembers it, and its marker follows the part picked", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/tools/project-docs");
  await choose(page, "Approved minor project");
  await startWriting(page);
  const parts = page.locator("#pd-parts");
  const nav = page.getByRole("navigation", { name: "Document parts" });
  await expect(nav).toBeVisible();

  // The marker sits on the part picked.
  const picked = nav.getByRole("button").nth(5);
  await picked.click();
  await expect(picked).toHaveAttribute("aria-current", "location");
  await expect
    .poll(() =>
      nav.evaluate((element) => {
        const marker = element.querySelector<HTMLElement>("span.pointer-events-none.absolute");
        const current = element.querySelector<HTMLElement>('[aria-current="location"]');
        return marker && current
          ? Math.round(marker.getBoundingClientRect().top - current.getBoundingClientRect().top)
          : null;
      }),
    )
    .toBe(0);

  // The logo and the name head the list: their part of the top bar ends where the list does.
  const name = page.getByRole("heading", { name: "Proposal & report writer" });
  const head = page.locator("header > div").first();
  const right = async (locator: Locator) => {
    const box = (await locator.boundingBox())!;
    return Math.round(box.x + box.width);
  };
  await expect.poll(() => right(head)).toBe(await right(parts));
  // The whole name fits, not cut short.
  expect(await name.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

  // Closed, the logo and the name go with the list; the button to open it stays.
  const logo = page.getByRole("link", { name: "Hernehoraa, home" });
  await page.getByRole("button", { name: "Hide the parts list" }).click();
  await expect.poll(async () => Math.round((await parts.boundingBox())?.width ?? -1)).toBe(0);
  await expect(parts).toHaveJSProperty("inert", true);
  await expect(logo).toBeHidden();
  await expect(page.getByRole("button", { name: "Show the parts list" })).toBeInViewport({ ratio: 1 });

  await page.reload();
  await expect(page.getByRole("button", { name: "Show the parts list" })).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => Math.round((await parts.boundingBox())?.width ?? -1)).toBe(0);
  await page.getByRole("button", { name: "Show the parts list" }).click();
  await expect.poll(async () => Math.round((await parts.boundingBox())?.width ?? -1)).toBe(240);
  await expect(parts).toHaveJSProperty("inert", false);
  await expect(logo).toBeVisible();
});

test("⌘B / Ctrl+B shows and hides the parts list, except while typing, where it makes text bold", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/tools/project-docs");
  await choose(page, "Approved minor project");
  await startWriting(page);
  const parts = page.locator("#pd-parts");
  const width = async () => Math.round((await parts.boundingBox())?.width ?? -1);
  await expect.poll(width).toBe(240);

  await page.locator("body").click({ position: { x: 5, y: 890 } });
  await page.keyboard.press("ControlOrMeta+b");
  await expect.poll(width).toBe(0);
  await expect(page.getByRole("button", { name: "Show the parts list" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+b");
  await expect.poll(width).toBe(240);

  // In a text box it's bold, and the list stays.
  const intro = page.getByLabel("Context and Importance text");
  await intro.click();
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.type("Bold");
  await expect(intro.locator("strong")).toHaveText("Bold");
  expect(await width()).toBe(240);
});

test("sections fold shut, stay so after a reload, and open again when a part inside is picked", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/tools/project-docs");
  await choose(page, "Approved minor project");
  await startWriting(page);
  const intro = page.getByLabel("Context and Importance text");
  await expect(intro).toBeVisible();

  // Folding a section hides what's in it, its sub-sections too, and says what's there.
  const fold = page.getByRole("button", { name: "Collapse 1 Introduction" });
  await fold.click();
  await expect(intro).toBeHidden();
  await expect(page.getByRole("button", { name: "Expand 1 Introduction" })).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("button", { name: /sub-sections?, folded$/ }).first()).toBeVisible();

  // It stays folded after a reload; picking a part inside it in the parts list opens it.
  await expect(page.getByText("Saved in this browser")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Expand 1 Introduction" })).toBeVisible({ timeout: 20_000 });
  await expect(intro).toBeHidden();
  await page
    .getByRole("navigation", { name: "Document parts" })
    .getByRole("button", { name: /Context and Importance/ })
    .click();
  await expect(intro).toBeVisible();
  await expect(intro).toBeInViewport();

  // Collapse all folds every chapter; Expand all opens everything.
  await page.getByRole("button", { name: "Collapse all" }).click();
  await expect(page.getByRole("button", { name: /^Collapse / })).toHaveCount(0);
  await page.getByRole("button", { name: "Expand all" }).click();
  await expect(intro).toBeVisible();
  await expect(page.getByRole("button", { name: /^Expand \d/ })).toHaveCount(0);
});

test("a chapter folds once everything in it is filled in, after the student leaves it", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/tools/project-docs");
  await choose(page, "Approved minor project");
  await startWriting(page);
  const context = page.getByLabel("Context and Importance text");
  const problem = page.getByLabel("Problem Statement text");
  const objectives = page.getByLabel("Objectives text");
  await expect(context).toBeVisible();

  await context.click();
  await page.keyboard.type("Students lose time formatting reports.");
  await problem.click();
  await page.keyboard.type("Formatting");
  // Complete now, but the student is still writing in it: it stays open.
  await page.waitForTimeout(300);
  await expect(problem).toBeVisible();
  await page.keyboard.type(" by hand is slow.");

  // Leaving it folds it, says so, and the line in its place says it's filled in; the form doesn't jump.
  await objectives.scrollIntoViewIfNeeded();
  const before = await objectives.boundingBox();
  await objectives.click();
  await expect(problem).toBeHidden();
  await expect(page.getByText("1. Introduction is filled in, so it's folded")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Filled in · .*, folded$/ })).toBeVisible();
  await expect(objectives).toBeFocused();
  const after = await objectives.boundingBox();
  expect(Math.abs(after!.y - before!.y)).toBeLessThan(2);

  // Undone (or opened again), it stays open while it has nothing left to fill in.
  await page.locator("[data-sonner-toast]").getByRole("button", { name: "Undo" }).click();
  await expect(problem).toBeVisible();
  await problem.click();
  await objectives.click();
  await page.waitForTimeout(300);
  await expect(problem).toBeVisible();

  // Folded by hand, a chapter's line says how much is left in it.
  await page.getByRole("button", { name: "Collapse 2 Objectives" }).click();
  await expect(page.getByRole("button", { name: /^1 to fill in · .*, folded$/ })).toBeVisible();
});

test("Next to fill in goes from one empty box to the next, and the bar counts the parts filled in", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/tools/project-docs");
  await choose(page, "Approved minor project");
  await startWriting(page);
  const bar = page.getByRole("progressbar", { name: "Parts filled in" });
  await expect(bar).toHaveAttribute("aria-valuetext", /^\d+ of \d+ parts filled in$/);
  const before = Number(await bar.getAttribute("aria-valuenow"));

  // A chapter in the parts list says how much is left in it.
  const parts = page.getByRole("navigation", { name: "Document parts" });
  await expect(parts.getByRole("button", { name: /^1\s*Introduction\s*3 still to fill in$/ })).toBeVisible();

  // From the top: the first missing cover detail, then the next (⌥N / Alt+N works while typing).
  await page.keyboard.press("Alt+KeyN");
  await expect(page.getByLabel("Project title")).toBeFocused();
  await page.keyboard.type("Campus Lost and Found");
  await page.keyboard.press("Alt+KeyN");
  const college = page.getByLabel("College", { exact: true });
  await expect(college).toBeFocused();
  await page.keyboard.type("Test College of Technology");

  // The button goes on from the box the student was in (it doesn't take the cursor itself).
  await page.getByRole("button", { name: "Next to fill in" }).click();
  await expect(page.getByLabel("Student 1 name")).toBeFocused();
  await page.keyboard.type("Asha Rai");
  // The cover details are a part, now filled in.
  await expect(bar).toHaveAttribute("aria-valuenow", String(before + 1));

  await page.keyboard.press("Alt+KeyN");
  await expect(page.getByLabel("Abstract")).toBeFocused();

  // Into a folded chapter (on from Collapse all, the box last in): it opens, with the cursor in its empty box.
  await page.getByRole("button", { name: "Collapse all" }).click();
  await page.keyboard.press("Alt+KeyN");
  await expect(page.getByLabel("Introduction text")).toBeFocused();
  await expect(page.getByRole("button", { name: "Collapse 1 Introduction" })).toBeVisible();
  await page.keyboard.press("Alt+KeyN");
  await expect(page.getByLabel("Context and Importance text")).toBeFocused();
  await expect(page.getByLabel("Context and Importance text")).toBeInViewport();
});

test("icon buttons show what they do in a tooltip, on hover and on keyboard focus", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/tools/project-docs");
  await choose(page, "Approved minor project");
  await startWriting(page);
  const tip = page.locator("[data-radix-popper-content-wrapper]");

  /** Moves the pointer onto the button from beside it, as a hand would. */
  async function hover(button: Locator) {
    await button.scrollIntoViewIfNeeded();
    const box = (await button.boundingBox())!;
    await page.mouse.move(box.x - 150, box.y + 250);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 });
  }

  await hover(page.getByRole("button", { name: "Unnumbered heading" }).nth(1));
  await expect(tip).toContainText("Leave this heading unnumbered, like REFERENCES");
  await hover(page.getByRole("button", { name: "Bold" }).first());
  await expect(tip).toContainText(/Bold\s*(⌘|Ctrl\+)B/);
  await hover(page.getByRole("button", { name: "Hide the parts list" }));
  await expect(tip).toContainText("Hide the parts list");

  // Keyboard: Shift+Tab from Italic lands on Bold.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Italic" }).first().focus();
  await page.keyboard.press("Shift+Tab");
  await expect(tip).toContainText("Bold");
});

test("Write with AI copies a prompt for the student's own agent, and its reply pasted beside the pages fills the parts it wrote, with Undo", async ({
  page,
  context,
  browser,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/tools/project-docs");
  await startWriting(page);
  await page.getByLabel("Project title").fill("My own title");
  const bar = page.getByRole("progressbar", { name: "Parts filled in" });
  await expect(bar).toHaveAttribute("aria-valuetext", /^\d+ of \d+ parts filled in$/);
  const before = Number(await bar.getAttribute("aria-valuenow"));

  // The prompt is made from this draft's outline, and holds nothing the student typed.
  // It comes with the AI prompt code: without it the menu asks for the code, then shows the prompt beside the pages.
  await fromMore(page, "Write with AI");
  await page.getByRole("menuitem", { name: "Enter your code" }).click();
  await enterCode(page, await makeCode(browser, "proposal", "ai_prompt"), "Get the prompt");
  await expect(page.getByRole("region", { name: "Paste your agent's reply" })).toContainText(
    "@@ 6.1 Functional Requirements",
  );
  // Each agent's item copies it and opens the agent's site in a new tab; "Copy prompt only" copies it for any other.
  await fromMore(page, "Write with AI");
  const chatGpt = page.getByRole("menuitem", { name: /^ChatGPT/ });
  await expect(chatGpt).toHaveAttribute("href", /^https:\/\/chatgpt\.com\/\?q=/);
  await expect(chatGpt).toHaveAttribute("target", "_blank");
  const claude = page.getByRole("menuitem", { name: /^Claude/ });
  await expect(claude).toHaveAttribute("href", /^https:\/\/claude\.ai\/new\?q=/);
  // ChatGPT and Claude open with the prompt in the box (?q=); Gemini has no such link.
  for (const link of [chatGpt, claude]) {
    const q = new URL((await link.getAttribute("href")) ?? "").searchParams.get("q");
    expect(q).toContain("@@ 6.1 Functional Requirements");
    expect(q).not.toContain("My own title");
  }
  await expect(page.getByRole("menuitem", { name: /^Gemini/ })).toHaveAttribute("href", /gemini\.google\.com/);
  expect(await page.getByRole("menuitem", { name: /^Gemini/ }).getAttribute("href")).not.toContain("q=");
  await page.getByRole("menuitem", { name: /^Copy prompt only/ }).click();
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Prompt copied" })).toBeVisible();
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  expect(prompt).toContain("@@ 6.1 Functional Requirements");
  expect(prompt).toContain("@@ Table 8.1 Estimated Budget");
  expect(prompt).not.toContain("My own title");

  // The agent's reply, chat around its code block and all, cut off before the end.
  const reply = [
    "Here is your proposal:",
    "```text",
    "@@ title",
    "Smart Queue for Hospital OPDs",
    "@@ abstract",
    "Patients at a hospital OPD wait for hours without knowing when their turn will come.",
    "@@ 1 Introduction",
    "Hospital outpatient departments in Kathmandu see hundreds of patients a day.",
    "@@ 3 Objectives",
    "- To issue tokens by SMS",
    "- To show each doctor their queue",
    "@@ Table 8.1 Estimated Budget",
    "Item | Description | Cost (NPR)",
    "Laptop | For development | 90,000",
    "@@ 12 Future Work",
    "Not in the outline.",
    "@@ continue",
    "```",
    "Say continue for the rest!",
  ].join("\n");
  // Pasted in a panel in the form's place, beside the pages.
  await fromMore(page, "Write with AI");
  await page.getByRole("menuitem", { name: "Paste its reply" }).click();
  const dialog = page.getByRole("region", { name: "Paste your agent's reply" });
  await expect(dialog.getByLabel("Its reply")).toBeFocused();
  await expect(page.getByLabel("Project title")).toBeHidden();
  await dialog.getByLabel("Its reply").fill(reply);
  const found = dialog.getByRole("region", { name: "What it fills" });
  await expect(found).toContainText("Fills 4 empty parts. 1 more has your own text:");
  await expect(found).toContainText("Not in this proposal’s outline, so left out: 12 Future Work.");
  await expect(found).toContainText("More to come: say “continue”");
  // The student's own title stays unless they tick it.
  const replaceTitle = dialog.getByRole("checkbox", { name: /Replace my title/ });
  await expect(replaceTitle).not.toBeChecked();
  await expect(dialog.getByRole("button", { name: "Fill in 4 parts" })).toBeVisible();
  await replaceTitle.check();
  await dialog.getByRole("button", { name: "Fill in 5 parts" }).click();
  await expect(dialog).toHaveCount(0);

  await expect(page.getByLabel("Project title")).toHaveValue("Smart Queue for Hospital OPDs");
  await expect(page.getByLabel("Introduction text")).toContainText("Hospital outpatient departments in Kathmandu");
  await expect(page.getByLabel("Objectives text")).toContainText("To show each doctor their queue");
  await expect(page.getByLabel("Abstract")).toContainText("Patients at a hospital OPD");
  // What it filled is there to be read: no chapter folds away.
  await expect(page.getByRole("button", { name: /^Expand / })).toHaveCount(0);
  expect(Number(await bar.getAttribute("aria-valuenow"))).toBeGreaterThanOrEqual(before + 3);
  await pagesShow(page, "Hospital outpatient departments in Kathmandu");
  await expect(preview(page)).toContainText("90,000");

  // Undo puts the draft back as it was.
  const undo = await heldUndo(page, "Filled in 5 parts from your agent");
  await undo.click();
  await expect(page.getByLabel("Project title")).toHaveValue("My own title");
  await expect(page.getByLabel("Introduction text")).not.toContainText("Hospital outpatient");
  await expect(bar).toHaveAttribute("aria-valuenow", String(before));
});

test("an agent's reply draws the diagrams: the use case lists, and the others on the canvas, with Undo", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/tools/project-docs");
  await startWriting(page);
  await page.getByLabel("Project title").fill("Smart Queue for Hospital OPDs");

  const reply = [
    "```text",
    "@@ Figure 7.1 Entity Relationship Diagram",
    "Entity: Patient (patient_id PK, name, phone)",
    "Entity: Token (token_id PK, token_number, status)",
    "Entity: Counter (counter_id PK, counter_number)",
    "Relationship: Patient 1-N Token (books)",
    "Relationship: Counter 1-N Token (serves)",
    "@@ Figure 7.2 Use Case Diagram",
    "Actor: Patient",
    "Actor: Receptionist",
    "Use case: Book a token (Patient)",
    "Use case: Issue a walk-in token (Receptionist)",
    "Use case: Log in (Patient, Receptionist)",
    "Include: Book a token > Log in",
    "@@ Figure 7.4 Class Diagram",
    "Class: Patient | patientId: int, name: String | bookToken()",
    "Class: Token | tokenId: int, status: String | issue()",
    "Association: Patient 1 -- * Token (books)",
    "```",
  ].join("\n");
  await fromMore(page, "Write with AI");
  await page.getByRole("menuitem", { name: "Paste its reply" }).click();
  const panel = page.getByRole("region", { name: "Paste your agent's reply" });
  await panel.getByLabel("Its reply").fill(reply);
  const draws = panel.getByRole("list", { name: "Diagrams it draws" });
  await expect(draws).toContainText("Draws Figure 7.1 Entity Relationship Diagram· 3 entities, 2 relationships");
  await expect(draws).toContainText("Draws Figure 7.2 Use Case Diagram· 2 actors, 3 use cases");
  await expect(draws).toContainText("Draws Figure 7.4 Class Diagram· 2 classes, 1 relationship");
  await panel.getByRole("button", { name: "Fill in 3 parts" }).click();
  await expect(panel).toHaveCount(0, { timeout: 30_000 });

  // The use case diagram is its lists, drawn in the pages as the student's own would be.
  const useCases = page.getByRole("region", { name: /Use Case Diagram/ });
  await expect(useCases.getByLabel("Actor 1", { exact: true })).toHaveValue("Patient");
  await expect(useCases.getByLabel("Use case 2", { exact: true })).toHaveValue("Issue a walk-in token");
  const useCaseFigure = preview(page).locator(".pd-diagram-figure").filter({ hasText: "Figure 7.2" });
  await expect(useCaseFigure.locator("svg")).toContainText("Book a token", { timeout: 30_000 });
  await expect(useCaseFigure.locator("svg")).toContainText("«include»");

  // The ER and class diagrams are drawings, as if drawn on the canvas, and open there to change.
  for (const label of ["Figure 7.1", "Figure 7.4"]) {
    await expect(preview(page).locator("figure").filter({ hasText: label }).locator("img")).toHaveAttribute(
      "src",
      /^data:image\/svg\+xml/,
    );
  }
  const er = page.getByRole("region", { name: /ER Diagram/ });
  await expect(er).toContainText("Drawn on the canvas");
  const canvas = page.getByRole("dialog", { name: "Figure 7.1 Entity Relationship Diagram: canvas" });
  await er.getByRole("button", { name: "Edit on canvas" }).click();
  await expect(canvas.locator("canvas").first()).toBeVisible({ timeout: 30_000 });
  await canvas.getByRole("button", { name: "Cancel" }).click();
  await expect(canvas).toHaveCount(0);

  // Undo takes all three back.
  const undo = await heldUndo(page, "Filled in 3 parts from your agent");
  await undo.click();
  await expect(useCases.getByLabel("Actor 1", { exact: true })).toHaveValue("User");
  await expect(er).not.toContainText("Drawn on the canvas");
  await expect(preview(page).locator("figure").filter({ hasText: "Figure 7.1" })).toContainText(
    "[Image for Figure 7.1 goes here]",
  );
});

test("the agent's chat (a demo) streams its reply into the draft part by part, stops when asked, with Undo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/tools/project-docs?agent=demo");
  await startWriting(page);
  await page.getByLabel("Project title").fill("My own title");
  // Counted while the chat hides the form (and the bar with it).
  const bar = page.getByRole("progressbar", { name: "Parts filled in", includeHidden: true });
  await expect(bar).toHaveAttribute("aria-valuetext", /^\d+ of \d+ parts filled in$/);
  const before = Number(await bar.getAttribute("aria-valuenow"));

  // The chat takes the form's place, beside the pages.
  await fromMore(page, "Write with AI");
  await page.getByRole("menuitem", { name: /^Chat with the agent/ }).click();
  const chat = page.getByRole("region", { name: "Agent" });
  await expect(page.getByLabel("Project title")).toBeHidden();

  // One part on request: it streams, fills, and the pages show it.
  await chat.getByRole("button", { name: "Write the objectives" }).click();
  await expect(chat.getByRole("button", { name: "Stop" })).toBeVisible();
  await expect(chat.getByRole("button", { name: "Undo" })).toBeVisible({ timeout: 30_000 });
  await pagesShow(page, "To replace the paper token with an online token.");
  await expect(bar).toHaveAttribute("aria-valuenow", String(before + 1));

  // A whole draft, stopped part-way: the finished parts stay, the student's title is left alone.
  await chat.getByRole("button", { name: /^Write a first draft/ }).click();
  await expect(chat.getByText(/^Writing /)).toBeVisible({ timeout: 15_000 });
  await expect(chat.getByRole("button", { name: /^1 Introduction$/ })).toBeVisible({ timeout: 30_000 });
  await chat.getByRole("button", { name: "Stop" }).click();
  await expect(chat.getByText(/^Stopped\. The \d+ parts? I'd finished stay in\./)).toBeVisible();
  await expect(chat.getByText("Left 1 with your own text alone: the title.")).toBeVisible();
  await pagesShow(page, "QueueEase");

  // Undo takes back that run only; the objectives from before stay.
  await chat.getByRole("button", { name: "Undo" }).last().click();
  await expect(chat.getByText("Undone: put back what was there before.")).toBeVisible();
  await expect(bar).toHaveAttribute("aria-valuenow", String(before + 1));

  // Back to the form, which has what the agent wrote.
  await chat.getByRole("button", { name: "Back to the form" }).click();
  await expect(page.getByLabel("Project title")).toHaveValue("My own title");
  await expect(page.getByLabel("Objectives text")).toContainText("To replace the paper token with an online token.");
  await expect(page.getByLabel("Introduction text")).not.toContainText("QueueEase");
});
