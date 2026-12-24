import { readFile } from "node:fs/promises";

import { expect as baseExpect, type Locator, type Page, test } from "@playwright/test";

/*
 * The defense slides (/tools/project-docs/slides): made from the report draft
 * saved in this browser, edited (a title, the order, a new slide), kept across
 * a reload, and downloaded as PowerPoint. Everything runs in the browser.
 */

const expect = baseExpect.configure({ timeout: 15_000 });

/** Pastes plain text into one of the writer's text boxes, as the clipboard hands it over. */
async function paste(box: Locator, text: string) {
  await box.click();
  await box.evaluate((element, plain) => {
    const data = new DataTransfer();
    data.setData("text/plain", plain);
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}

/** The slides as the list names them, in order. */
const slideNames = (page: Page) =>
  page
    .getByRole("navigation", { name: "Slides" })
    .getByRole("button")
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label")));

/** The form's title box under the slide (the slide's own title is a textbox with the same name). */
const titleInput = (page: Page) => page.locator('input[id^="sd-title-"]');

/** A short report with a problem statement, and the slides made from it. */
async function openSlides(page: Page) {
  await page.goto("/tools/project-docs");
  await page.getByText("Final project report").click();
  await page.getByRole("button", { name: "Start writing" }).click();
  await page.getByLabel("Project title").fill("Campus Lost and Found");
  await page.getByLabel("Student 1 name").fill("Asha Rai");
  await paste(
    page.getByLabel("Problem Definition text"),
    "Students lose things on campus every week. Owners rarely get them back.",
  );
  await page.getByRole("button", { name: "Slides" }).click();
  await expect(page).toHaveURL(/\/tools\/project-docs\/slides\?report=[^&]+$/);
  const list = page.getByRole("navigation", { name: "Slides" });
  await expect(list.getByRole("button", { name: "Slide 1: Campus Lost and Found" })).toBeVisible();
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  return { list, preview: page.locator("main .sd-slide") };
}

test("without a report the slides page sends the student to write one", async ({ page }) => {
  await page.goto("/tools/project-docs/slides");
  await expect(page.getByRole("heading", { name: /Slides come from the report/ })).toBeVisible();
  await page.getByRole("link", { name: "Write the report" }).click();
  await expect(page.getByRole("radio", { name: "Final project report" })).toBeChecked();
});

test("slides made from the report: edit, reorder, add, keep across a reload and download as PowerPoint", async ({
  page,
}) => {
  await page.goto("/tools/project-docs");
  await page.getByText("Final project report").click();
  await page.getByRole("button", { name: "Start writing" }).click();
  await page.getByLabel("Project title").fill("Campus Lost and Found");
  await page.getByLabel("Student 1 name").fill("Asha Rai");
  await paste(
    page.getByLabel("Problem Definition text"),
    "Students lose things on campus every week. Owners rarely get them back.",
  );
  await paste(page.getByLabel("Project Objectives text"), "- To list found items\n- To tell owners");

  // Straight to the slides: the report is saved first, so its last words are on them.
  await page.getByRole("button", { name: "Slides" }).click();
  await expect(page).toHaveURL(/\/tools\/project-docs\/slides\?report=[^&]+$/);
  const list = page.getByRole("navigation", { name: "Slides" });
  await expect(list.getByRole("button", { name: "Slide 1: Campus Lost and Found" })).toBeVisible();
  expect(await slideNames(page)).toEqual([
    "Slide 1: Campus Lost and Found",
    "Slide 2: Problem statement",
    "Slide 3: Objectives",
    "Slide 4: Methodology",
    "Slide 5: Use Case Diagram",
    "Slide 6: Gantt Chart",
    "Slide 7: Results",
    "Slide 8: Conclusion",
    "Slide 9: Future work",
    "Slide 10: Thank you",
  ]);
  const preview = page.locator("main .sd-slide");
  await expect(preview).toContainText("Presented by Asha Rai");

  await list.getByRole("button", { name: "Slide 2: Problem statement" }).click();
  await expect(preview.locator("li")).toHaveText([
    "Students lose things on campus every week",
    "Owners rarely get them back",
  ]);

  // Edit the objectives' slide, then move it above the problem.
  await list.getByRole("button", { name: "Slide 3: Objectives" }).click();
  await titleInput(page).fill("What we set out to do");
  await page.getByLabel("Points", { exact: true }).fill("List found items\nTell owners by email");
  await expect(preview.locator("li")).toHaveText(["List found items", "Tell owners by email"]);
  await page.getByRole("button", { name: "Move up" }).click();
  await expect(list.getByRole("button", { name: "Slide 2: What we set out to do" })).toBeVisible();
  await expect(list.getByRole("button", { name: "Slide 3: Problem statement" })).toBeVisible();

  // A new slide after it, then removing one (and Undo).
  await page.getByRole("button", { name: "Add a slide" }).click();
  await page.getByRole("menuitem", { name: "Points" }).click();
  await expect(titleInput(page)).toBeFocused();
  await titleInput(page).fill("Demo");
  await expect(list.getByRole("button", { name: "Slide 3: Demo" })).toBeVisible();
  await list.getByRole("button", { name: "Slide 6: Use Case Diagram" }).click();
  await expect(preview.locator("img")).toBeVisible();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(list.getByRole("button", { name: /Use Case Diagram/ })).toHaveCount(0);
  await page.locator("[data-sonner-toast]").getByRole("button", { name: "Undo" }).click();
  await expect(list.getByRole("button", { name: "Slide 6: Use Case Diagram" })).toBeVisible();

  // Kept in this browser. (The writer stays on the page too, hidden: Next keeps a page left behind.)
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  await page.reload();
  await expect(list.getByRole("button", { name: "Slide 2: What we set out to do" })).toBeVisible();
  await expect(list.getByRole("button", { name: "Slide 3: Demo" })).toBeVisible();
  await expect(list.getByRole("button")).toHaveCount(11);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "PowerPoint" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("campus-lost-and-found-slides.pptx");
  const pptx = await readFile((await download.path())!);
  expect(pptx.subarray(0, 2).toString()).toBe("PK");
  // A slide each (a zip lists its files' names as they are).
  expect(pptx.includes("ppt/slides/slide11.xml")).toBe(true);
  expect(pptx.includes("ppt/slides/slide12.xml")).toBe(false);

  // Save as PDF prints a copy of every slide (recorded here instead of the dialog), which goes once printed.
  await page.evaluate(() => {
    window.print = () => {
      const host = document.querySelector("#sd-print-host");
      (window as unknown as { printed: string }).printed =
        `${host?.querySelectorAll(".sd-slide").length} ${host?.textContent ?? ""}`;
      window.dispatchEvent(new Event("afterprint"));
    };
  });
  await page.getByRole("button", { name: "Save as PDF" }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { printed?: string }).printed ?? ""))
    .toMatch(/^11 .*What we set out to do.*Demo/);
  await expect(page.locator("#sd-print-host")).toHaveCount(0);
});

test("the report changed since the slides were made: the student can make them again, and undo that", async ({
  page,
}) => {
  await page.goto("/tools/project-docs");
  await page.getByText("Final project report").click();
  await page.getByRole("button", { name: "Start writing" }).click();
  await page.getByLabel("Project title").fill("First title");
  await page.getByRole("button", { name: "Slides" }).click();
  const list = page.getByRole("navigation", { name: "Slides" });
  await expect(list.getByRole("button", { name: "Slide 1: First title" })).toBeVisible();
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();

  await expect(page.getByRole("link", { name: "Back to the report" })).toHaveAttribute(
    "href",
    /^\/tools\/project-docs\?draft=[^&]+$/,
  );
  // Client-side, back to the writer Next kept: it reads its draft again as it shows, which must not land over the
  // typing below.
  // Reads are slowed (the value is read now and handed over late), so the draft read lands after the typing, as it
  // can on a slow disk.
  await page.evaluate(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (...args) {
      const request = get.apply(this, args);
      if (typeof args[0] !== "string" || !args[0].startsWith("draft:")) return request;
      Object.defineProperty(request, "onsuccess", {
        set: (handler: ((event: Event) => void) | null) => {
          request.addEventListener("success", (event) => setTimeout(() => handler?.(event), 800));
        },
      });
      return request;
    };
  });
  await page.getByRole("link", { name: "Back to the report" }).click();
  await expect(page.getByLabel("Project title")).toHaveValue("First title");
  await page.getByLabel("Project title").fill("Second title");
  // Long enough for the draft read to have landed: the typing must still be there.
  await page.waitForTimeout(1000);
  await expect(page.getByLabel("Project title")).toHaveValue("Second title");
  await page.getByRole("button", { name: "Slides" }).click();
  await expect(page.getByText("Your report changed since these slides were made.")).toBeVisible();
  await page.getByRole("button", { name: "Make them again" }).click();
  // The report has figures (a use case diagram, a Gantt chart), so it asks which to keep first.
  await page
    .getByRole("dialog", { name: "Make the slides again" })
    .getByRole("button", { name: "Make them again" })
    .click();
  await expect(list.getByRole("button", { name: "Slide 1: Second title" })).toBeVisible();
  await expect(page.getByText("Your report changed since these slides were made.")).toHaveCount(0);
  await page.locator("[data-sonner-toast]").getByRole("button", { name: "Undo" }).click();
  await expect(list.getByRole("button", { name: "Slide 1: First title" })).toBeVisible();
});

test("on a phone the slides list runs across the top and the slide fits the screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/tools/project-docs");
  await page.getByText("Final project report").click();
  await page.getByRole("button", { name: "Start writing" }).click();
  await page.getByLabel("Project title").fill("Phone deck");
  // Below md, Slides sits in the More menu.
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Make defense slides" }).click();
  await expect(page.getByRole("navigation", { name: "Slides" })).toBeVisible();
  const slide = await page.locator("main .sd-frame").boundingBox();
  expect(slide && slide.x >= 0 && slide.x + slide.width <= 375).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("the title is typed on the slide itself and follows the form, and survives a reload", async ({ page }) => {
  const { list, preview } = await openSlides(page);
  await list.getByRole("button", { name: "Slide 2: Problem statement" }).click();
  const title = preview.getByRole("textbox", { name: "Slide title" });
  await title.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Why it matters");
  await expect(list.getByRole("button", { name: "Slide 2: Why it matters" })).toBeVisible();
  await expect(titleInput(page)).toHaveValue("Why it matters");
  // And the other way: the form's box shows on the slide.
  await titleInput(page).fill("Why this matters");
  await expect(title).toHaveText("Why this matters");
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  await page.reload();
  await expect(list.getByRole("button", { name: "Slide 2: Why this matters" })).toBeVisible();
});

test("Enter splits a point at the caret and Backspace at the start joins it back", async ({ page }) => {
  const { list, preview } = await openSlides(page);
  await list.getByRole("button", { name: "Slide 2: Problem statement" }).click();
  const points = page.getByLabel("Points", { exact: true });
  await expect(points).toHaveValue("Students lose things on campus every week\nOwners rarely get them back");
  await preview.getByRole("textbox", { name: "Point 1" }).click();
  // A click puts the caret where it lands (which depends on the fonts): go to the end, then back to after "Students".
  await page.keyboard.press("End");
  for (let step = 0; step < " lose things on campus every week".length; step++) await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(points).toHaveValue("Students\nlose things on campus every week\nOwners rarely get them back");
  await expect(preview.getByRole("textbox", { name: "Point 2" })).toBeFocused();
  await page.keyboard.press("Backspace");
  await expect(points).toHaveValue("Students lose things on campus every week\nOwners rarely get them back");
  await expect(preview.getByRole("textbox", { name: "Point 1" })).toBeFocused();
});

test("arrow keys move between slides, except while typing", async ({ page }) => {
  const { list, preview } = await openSlides(page);
  await page.keyboard.press("ArrowDown");
  await expect(list.getByRole("button", { name: /^Slide 2:/ })).toHaveAttribute("aria-current", "true");
  await preview.getByRole("textbox", { name: "Slide title" }).click();
  await page.keyboard.press("ArrowDown");
  await expect(list.getByRole("button", { name: /^Slide 2:/ })).toHaveAttribute("aria-current", "true");
});

test("Present mode: P opens it, the arrows move, Escape stops on that slide", async ({ page }) => {
  const { list } = await openSlides(page);
  await page.keyboard.press("p");
  const presenting = page.getByRole("dialog", { name: "Presenting" });
  await expect(presenting).toBeVisible();
  await expect(presenting.getByText(/^1 \/ \d+$/)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(presenting.getByText(/^2 \/ \d+$/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(presenting).toHaveCount(0);
  await expect(list.getByRole("button", { name: /^Slide 2:/ })).toHaveAttribute("aria-current", "true");
});

test("the theme: a highlight colour and dark paper show on the slide and are kept", async ({ page }) => {
  const { preview } = await openSlides(page);
  const variable = (name: string) =>
    preview.evaluate((element, key) => getComputedStyle(element).getPropertyValue(key).trim().toUpperCase(), name);
  await page.getByRole("button", { name: "Theme" }).click();
  await page.getByRole("button", { name: "Blue" }).click();
  await expect.poll(() => variable("--sd-mark")).toBe("#BFDBFE");
  await page.getByText("Dark", { exact: true }).click();
  await expect.poll(() => variable("--sd-paper")).toBe("#18181B");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  await page.reload();
  await expect.poll(() => variable("--sd-mark")).toBe("#BFDBFE");
  await expect.poll(() => variable("--sd-paper")).toBe("#18181B");
});

test("speaker notes are kept and show in Present mode", async ({ page }) => {
  await openSlides(page);
  await page.getByLabel("Speaker notes").fill("Say hello, then the problem.");
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Speaker notes")).toHaveValue("Say hello, then the problem.");
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("p");
  const presenting = page.getByRole("dialog", { name: "Presenting" });
  await page.keyboard.press("n");
  await expect(presenting.getByText("Say hello, then the problem.")).toBeVisible();
});

test("a second tab of the slides notices a save in the first, stops saving and offers a reload", async ({
  page,
  context,
}) => {
  const { list } = await openSlides(page);
  const second = await context.newPage();
  await second.goto(page.url());
  const secondList = second.getByRole("navigation", { name: "Slides" });
  await expect(secondList.getByRole("button", { name: "Slide 2: Problem statement" })).toBeVisible();
  await expect(second.getByText("Changed in another tab")).toHaveCount(0);

  await list.getByRole("button", { name: "Slide 2: Problem statement" }).click();
  await titleInput(page).fill("From the first tab");
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  await expect(second.getByText("Changed in another tab; this tab no longer saves.")).toBeVisible();
  // The first tab stays the live one.
  await expect(page.getByText("Changed in another tab")).toHaveCount(0);

  // The out-of-date tab's edit isn't saved over the first one's.
  await secondList.getByRole("button", { name: "Slide 3: Objectives" }).click();
  await second.locator('input[id^="sd-title-"]').fill("Never saved");
  await second.waitForTimeout(1200);
  await second.getByRole("button", { name: "Reload" }).click();
  await expect(secondList.getByRole("button", { name: "Slide 2: From the first tab" })).toBeVisible();
  await expect(secondList.getByRole("button", { name: /Never saved/ })).toHaveCount(0);
});

test("making the slides again lets the student leave a figure out, and Cancel changes nothing", async ({ page }) => {
  const { list } = await openSlides(page);
  await expect(list.getByRole("button", { name: /Use Case Diagram/ })).toBeVisible();
  await expect(list.getByRole("button", { name: /Gantt Chart/ })).toBeVisible();

  await page.getByRole("button", { name: "Rebuild" }).click();
  const dialog = page.getByRole("dialog", { name: "Make the slides again" });
  await expect(dialog.getByRole("checkbox")).toHaveCount(2);
  await expect(dialog.getByRole("checkbox", { name: "Use Case Diagram" })).toBeChecked();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(list.getByRole("button", { name: /Use Case Diagram/ })).toBeVisible();

  await page.getByRole("button", { name: "Rebuild" }).click();
  await dialog.getByRole("checkbox", { name: "Use Case Diagram" }).uncheck();
  await dialog.getByRole("button", { name: "Make them again" }).click();
  await expect(list.getByRole("button", { name: /Use Case Diagram/ })).toHaveCount(0);
  await expect(list.getByRole("button", { name: /Gantt Chart/ })).toBeVisible();
});
