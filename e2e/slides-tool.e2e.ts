import { readFile } from "node:fs/promises";

import { expect as baseExpect, type Page, test } from "@playwright/test";

/*
 * The Slides tool (/tools/slides): a presentation of the student's own, not
 * built from a report. It opens as a title, a points and a closing slide; the
 * title slide says who presents and to whom; slides in the new layouts are
 * added and filled; everything is kept across a reload and downloads as
 * PowerPoint. It's saved apart from the defense slides.
 */

const expect = baseExpect.configure({ timeout: 15_000 });

/** The slides as the list names them, in order. */
const slideNames = (page: Page) =>
  page
    .getByRole("navigation", { name: "Slides" })
    .getByRole("button")
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label")));

/** The form under the slide (the slide's own text boxes have the same names). */
const form = (page: Page) => page.getByRole("region", { name: /^Slide \d+$/ });

async function addSlide(page: Page, layout: string) {
  await page.getByRole("button", { name: "Add a slide" }).click();
  await page.getByRole("menuitem", { name: layout }).click();
}

test("a presentation of your own: who presents, the new layouts, kept across a reload, as PowerPoint", async ({
  page,
}) => {
  await page.goto("/tools/slides");
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  expect(await slideNames(page)).toEqual(["Slide 1: Untitled", "Slide 2: Untitled", "Slide 3: Thank you"]);
  const preview = page.locator("main .sd-slide");

  // The title slide: the course above, the title, who presents and to whom.
  await form(page).getByLabel("Above the title").fill("Software Engineering, BCA 4th semester");
  await form(page).getByLabel("Slide title").fill("Agile in Nepali software companies");
  await form(page).getByLabel("Presented by").fill("Sita Sharma (Roll no. 12)\nHari Karki (Roll no. 18)");
  await form(page).getByLabel("Presented to").fill("Ram Thapa, Lecturer");
  await expect(preview.locator(".sd-kicker")).toHaveText("Software Engineering, BCA 4th semester");
  await expect(preview.locator(".sd-people-group").first()).toContainText("Hari Karki (Roll no. 18)");

  // Two columns, typed in the form and on the slide itself.
  await addSlide(page, "Two columns");
  await expect(form(page).getByLabel("Slide title")).toBeFocused();
  await form(page).getByLabel("Slide title").fill("Waterfall and Agile");
  await form(page).getByLabel("Left heading").fill("Waterfall");
  await form(page).getByLabel("Left points").fill("Plan everything first\nOne release at the end");
  await preview.getByRole("textbox", { name: "Right heading" }).fill("Agile");
  await expect(form(page).getByLabel("Right heading")).toHaveValue("Agile");
  await expect(preview.locator(".sd-column").first().locator("li")).toHaveText([
    "Plan everything first",
    "One release at the end",
  ]);

  // A big number, a quote and a section break.
  await addSlide(page, "Big number");
  await form(page).getByLabel("Slide title").fill("Teams using Scrum");
  await form(page).getByLabel("The number").fill("68%");
  await form(page).getByLabel("Lines under it").fill("of the 25 companies we asked");
  await expect(preview.locator(".sd-stat")).toHaveText("68%");
  await addSlide(page, "Quote");
  await form(page).getByLabel("Quote").fill("Responding to change over following a plan.");
  await form(page).getByLabel("Who said it").fill("The Agile Manifesto, 2001");
  await addSlide(page, "Section break");
  await form(page).getByLabel("Section name").fill("What we found");

  // A slide switched to another layout keeps its words.
  await form(page).getByLabel("Layout").selectOption("points");
  await expect(preview.locator(".sd-title")).toHaveText("What we found");
  await form(page).getByLabel("Layout").selectOption("section");

  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  await page.reload();
  const kept = [
    "Slide 1: Agile in Nepali software companies",
    "Slide 2: Waterfall and Agile",
    "Slide 3: Teams using Scrum",
    "Slide 4: Responding to change over following a plan.",
    "Slide 5: What we found",
    "Slide 6: Untitled",
    "Slide 7: Thank you",
  ];
  await expect.poll(() => slideNames(page)).toEqual(kept);
  await page
    .getByRole("navigation", { name: "Slides" })
    .getByRole("button", { name: "Slide 2: Waterfall and Agile" })
    .click();
  await expect(form(page).getByLabel("Right heading")).toHaveValue("Agile");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "PowerPoint" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("agile-in-nepali-software-companies-slides.pptx");
  const pptx = await readFile((await download.path())!);
  expect(pptx.subarray(0, 2).toString()).toBe("PK");
  expect(pptx.includes("ppt/slides/slide7.xml")).toBe(true);
  expect(pptx.includes("ppt/slides/slide8.xml")).toBe(false);
});

test("the Slides tool keeps its own deck: the defense slides don't see it, and New can be undone", async ({ page }) => {
  await page.goto("/tools/slides");
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  await form(page).getByLabel("Slide title").fill("Solar power in Nepal");
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();

  // No report in this browser: the defense slides still have nothing to show.
  await page.goto("/tools/project-docs/slides");
  await expect(page.getByRole("heading", { name: /Slides come from the report/ })).toBeVisible();

  await page.goto("/tools/slides");
  await expect.poll(() => slideNames(page)).toContain("Slide 1: Solar power in Nepal");
  await page.getByRole("button", { name: "New" }).click();
  await expect.poll(() => slideNames(page)).toEqual(["Slide 1: Untitled", "Slide 2: Untitled", "Slide 3: Thank you"]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => slideNames(page)).toContain("Slide 1: Solar power in Nepal");
});

test("a style changes the whole deck's look, shows on the deck's own first slide, and is kept", async ({ page }) => {
  await page.goto("/tools/slides");
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  await form(page).getByLabel("Slide title").fill("Solar power in Nepal");
  const preview = page.locator("main .sd-slide");
  await expect(preview).toHaveAttribute("data-style", "paper");

  await page.getByRole("button", { name: "Theme" }).click();
  const editorial = page.getByRole("button", { name: "Editorial", exact: true });
  // Each choice is drawn on the deck's own title slide.
  await expect(editorial.locator(".sd-hero")).toHaveText("Solar power in Nepal");
  await editorial.click();
  await expect(editorial).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(preview).toHaveAttribute("data-style", "editorial");
  await expect(page.getByRole("navigation", { name: "Slides" }).locator(".sd-slide").last()).toHaveAttribute(
    "data-style",
    "editorial",
  );

  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  await page.reload();
  await expect(page.locator("main .sd-slide")).toHaveAttribute("data-style", "editorial");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "PowerPoint" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("solar-power-in-nepal-slides.pptx");
});
