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
  await expect(page).toHaveURL(/\/tools\/project-docs\/slides$/);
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
  await page.getByLabel("Slide title").fill("What we set out to do");
  await page.getByLabel("Points").fill("List found items\nTell owners by email");
  await expect(preview.locator("li")).toHaveText(["List found items", "Tell owners by email"]);
  await page.getByRole("button", { name: "Move up" }).click();
  await expect(list.getByRole("button", { name: "Slide 2: What we set out to do" })).toBeVisible();
  await expect(list.getByRole("button", { name: "Slide 3: Problem statement" })).toBeVisible();

  // A new slide after it, then removing one (and Undo).
  await page.getByRole("button", { name: "Add a slide" }).click();
  await expect(page.getByLabel("Slide title")).toBeFocused();
  await page.getByLabel("Slide title").fill("Demo");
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
    "/tools/project-docs?kind=report",
  );
  // A fresh load: the writer kept from before (Next keeps it, hidden) reads its draft again as it shows, which could
  // land after the typing below.
  await page.goto("/tools/project-docs?kind=report");
  await expect(page.getByLabel("Project title")).toHaveValue("First title");
  await page.getByLabel("Project title").fill("Second title");
  await page.getByRole("button", { name: "Slides" }).click();
  await expect(page.getByText("Your report changed since these slides were made.")).toBeVisible();
  await page.getByRole("button", { name: "Make them again" }).click();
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
