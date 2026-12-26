import { readFile } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";

import { expect as baseExpect, type Page, test } from "@playwright/test";
import { startWriting } from "./start-screen";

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
/** The big preview of the open slide, where its picture's controls are. */
const onSlide = (page: Page) => page.locator("main .sd-slide");

/** Picks a choice on the start screen (its name begins with its label; its hint follows). */
const pick = (page: Page, label: string) =>
  page.getByRole("button", { name: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) }).click();

/** Starts a blank presentation (a title, a points and a closing slide) from the start screen. */
async function fillBlank(page: Page) {
  await pick(page, "Blank");
  await pick(page, "Fill it in myself");
}

/** A first visit: the start screen, then a blank presentation, saved and opened at its own link. */
async function startBlank(page: Page) {
  await page.goto("/tools/slides");
  await fillBlank(page);
  await expect(page).toHaveURL(/\/tools\/slides\?deck=[\w-]+$/);
  await expect(form(page).getByLabel("Slide title")).toBeVisible();
}

/** Goes on from one of the AI questions with its button. */
async function answersStep(page: Page, button: "Skip" | "Next") {
  await page.getByRole("button", { name: button }).click();
}

/** From a presentation to the list of them all, through the All menu. */
async function toList(page: Page) {
  await page.getByRole("button", { name: "Your presentations" }).click();
  await page.getByRole("menuitem", { name: "See all presentations" }).click();
}

async function addSlide(page: Page, layout: string) {
  await page.getByRole("button", { name: "Add a slide" }).click();
  await page.getByRole("menuitem", { name: layout }).click();
}

test("a presentation of your own: who presents, the new layouts, kept across a reload, as PowerPoint", async ({
  page,
}) => {
  await startBlank(page);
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

/**
 * The text of a zip's files whose names match, read from its central directory with Node's own zlib (a .pptx is a
 * zip): enough for a test to look inside a PowerPoint file without a zip library.
 */
function zipEntries(zip: Buffer, name: RegExp): string[] {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const found: string[] = [];
  for (let index = 0; index < count; index++) {
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const skip = nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    const local = zip.readUInt32LE(at + 42);
    const entry = zip.subarray(at + 46, at + 46 + nameLength).toString();
    if (name.test(entry)) {
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + size);
      found.push((method === 8 ? inflateRawSync(data) : data).toString());
    }
    at += 46 + skip;
  }
  return found;
}

/** A 1x1 PNG: the smallest picture the browser still opens. */
const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("a picture slide: a picture chosen from a file shows on the slide, is kept (even after the writer opens), and goes in PowerPoint", async ({
  page,
}) => {
  await startBlank(page);
  const preview = page.locator("main .sd-slide");
  await addSlide(page, "Picture and text");
  await form(page).getByLabel("Slide title").fill("Our water filter");
  await form(page).getByLabel("Points", { exact: true }).fill("Clay and sand\nCosts Rs 800");
  await form(page).getByLabel("Describe the picture").fill("a photo of the water filter");

  // No picture yet: the box says what goes there.
  await expect(preview.locator(".sd-picture-empty")).toContainText("[image: a photo of the water filter]");
  await expect(preview.locator("img")).toHaveCount(0);

  await onSlide(page)
    .locator("input[type=file]")
    .setInputFiles({ name: "filter.png", mimeType: "image/png", buffer: tinyPng });
  await expect(preview.locator("img.sd-image")).toHaveAttribute("src", /^blob:/);
  await expect(preview.locator("img.sd-image")).toHaveAttribute("alt", "a photo of the water filter");
  await expect(onSlide(page).getByRole("button", { name: "Remove picture" })).toBeVisible();
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();

  // Kept across a reload.
  await page.reload();
  await page
    .getByRole("navigation", { name: "Slides" })
    .getByRole("button", { name: "Slide 2: Our water filter" })
    .click();
  await expect(preview.locator("img.sd-image")).toHaveAttribute("src", /^blob:/);
  const deckUrl = page.url();

  // Opening the writer (which prunes the pictures nobody uses) and the list leaves the picture alone.
  await page.goto("/tools/project-docs");
  await startWriting(page);
  await expect(page.getByText("Saved in this browser")).toBeVisible();
  await page.goto("/tools/slides");
  await expect(page.getByRole("list", { name: "Your presentations" })).toBeVisible();
  await page.goto(deckUrl);
  await page
    .getByRole("navigation", { name: "Slides" })
    .getByRole("button", { name: "Slide 2: Our water filter" })
    .click();
  await expect(preview.locator("img.sd-image")).toHaveAttribute("src", /^blob:/);
  expect(await preview.locator("img.sd-image").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);

  // Full picture: the same picture covers the slide, with the title on a band.
  await form(page).getByLabel("Layout").selectOption("photo");
  await expect(preview.locator(".sd-photo img.sd-image-cover")).toBeVisible();
  await expect(preview.locator(".sd-photo-title")).toHaveText("Our water filter");

  // Taking the picture off brings the box back; pasting one (here into a text box, as a screenshot is) fills it again.
  await onSlide(page).getByRole("button", { name: "Remove picture" }).click();
  await expect(preview.locator(".sd-picture-empty")).toContainText("[image: a photo of the water filter]");
  await form(page)
    .getByLabel("Describe the picture")
    .evaluate(
      (element, bytes) => {
        const data = new DataTransfer();
        data.items.add(new File([new Uint8Array(bytes)], "screenshot.png", { type: "image/png" }));
        element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
      },
      [...tinyPng],
    );
  await expect(preview.locator("img.sd-image-cover")).toBeVisible();
  await expect(form(page).getByLabel("Describe the picture")).toHaveValue("a photo of the water filter");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "PowerPoint" }).click(),
  ]);
  const pptx = await readFile((await download.path())!);
  expect(pptx.includes("ppt/media/")).toBe(true);
});

test("a points slide takes a picture without a new slide, and the line between points and picture resizes it", async ({
  page,
}) => {
  await startBlank(page);
  const preview = onSlide(page);
  await addSlide(page, "Points");
  await form(page).getByLabel("Slide title").fill("Our water filter");
  await form(page).getByLabel("Points", { exact: true }).fill("Clay and sand\nCosts Rs 800");

  // Add a picture: the same slide becomes picture and text, its points kept, the picture's buttons on the slide.
  await form(page).getByRole("button", { name: "Add a picture" }).click();
  await expect(preview).toHaveAttribute("data-layout", "picture");
  await expect(preview.locator(".sd-points li")).toHaveText(["Clay and sand", "Costs Rs 800"]);
  await expect(preview.getByRole("button", { name: "Choose a picture" })).toBeVisible();
  await expect(form(page).getByRole("button", { name: "Add a picture" })).toHaveCount(0);

  // Back to points, then a pasted picture does the same switch and fills it.
  await form(page).getByLabel("Layout").selectOption("points");
  await form(page)
    .getByLabel("Slide title")
    .evaluate(
      (element, bytes) => {
        const data = new DataTransfer();
        data.items.add(new File([new Uint8Array(bytes)], "screenshot.png", { type: "image/png" }));
        element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
      },
      [...tinyPng],
    );
  await expect(preview).toHaveAttribute("data-layout", "picture");
  await expect(preview.locator("img.sd-image")).toHaveAttribute("src", /^blob:/);
  await expect(preview.locator(".sd-points li")).toHaveCount(2);

  // The line between them: the arrow keys and End move it in steps; the picture's box follows, and it's kept.
  const line = preview.getByRole("separator", { name: "Picture size" });
  await expect(line).toHaveAttribute("aria-valuenow", "55");
  const before = (await preview.locator(".sd-picture-box").boundingBox())!.width;
  await line.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(line).toHaveAttribute("aria-valuenow", "60");
  await page.keyboard.press("Home");
  await expect(line).toHaveAttribute("aria-valuenow", "70");
  expect((await preview.locator(".sd-picture-box").boundingBox())!.width).toBeGreaterThan(before);
  await page.keyboard.press("End");
  await expect(line).toHaveAttribute("aria-valuenow", "35");
  expect((await preview.locator(".sd-picture-box").boundingBox())!.width).toBeLessThan(before);
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  await page.reload();
  await page
    .getByRole("navigation", { name: "Slides" })
    .getByRole("button", { name: "Slide 2: Our water filter" })
    .click();
  await expect(preview.getByRole("separator", { name: "Picture size" })).toHaveAttribute("aria-valuenow", "35");
});

/** Openverse, answered from here: the e2e never reaches the real one (it allows 10 searches a day). */
async function mockOpenverse(page: Page, searches: string[], status = 200) {
  const result = (id: string, title: string, creator: string) => ({
    id,
    title,
    thumbnail: `https://api.openverse.org/v1/images/${id}/thumb/`,
    width: 800,
    height: 600,
    creator,
    license: "by",
    license_version: "2.0",
    foreign_landing_url: `https://www.flickr.com/photos/${id}`,
    mature: false,
  });
  await page.route("https://api.openverse.org/v1/images/?**", (route) => {
    searches.push(new URL(route.request().url()).searchParams.get("q") ?? "");
    return route.fulfill({
      status,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({
        result_count: 2,
        results: [
          result("aaa", "Water Filter", "HomeSpot HQ"),
          result("bbb", "Clay Pot", "Sita Rai"),
          { ...result("ccc", "Not shown", "Nobody"), mature: true },
        ],
      }),
    });
  });
  await page.route("https://api.openverse.org/v1/images/*/thumb/", (route) =>
    route.fulfill({
      contentType: "image/png",
      headers: { "access-control-allow-origin": "*" },
      body: tinyPng,
    }),
  );
}

test("a picture slide: a picture found by search fills the slide with its credit, on the slide and under the field", async ({
  page,
}) => {
  const searches: string[] = [];
  await mockOpenverse(page, searches);
  await startBlank(page);
  const preview = page.locator("main .sd-slide");
  await addSlide(page, "Picture and text");
  await form(page).getByLabel("Slide title").fill("Our water filter");
  await form(page).getByLabel("Describe the picture").fill("water filter");

  const searchButton = onSlide(page).getByRole("button", { name: "Search pictures" });
  await searchButton.click();
  // A panel beside the slide, not over it: the slide stays in view, to its left.
  const dialog = page.getByRole("region", { name: "Search pictures" });
  await expect(dialog.getByText(/^For slide \d+\./)).toBeVisible();
  await expect(dialog.getByText("A network gets 10 searches a day.", { exact: false })).toBeVisible();
  await expect(searchButton).toHaveAttribute("aria-expanded", "true");
  const [panelBox, slideBox] = [await dialog.boundingBox(), await preview.boundingBox()];
  expect(slideBox!.x + slideBox!.width).toBeLessThanOrEqual(panelBox!.x + 1);
  // The box starts from what the slide says the picture shows, and nothing is searched until it's asked for.
  const box = dialog.getByRole("textbox", { name: "Search for" });
  await expect(box).toHaveValue("water filter");
  await box.fill("clay water filter");
  await page.waitForTimeout(500);
  expect(searches).toEqual([]);

  await box.press("Enter");
  const list = dialog.getByRole("list", { name: "Pictures found" });
  await expect(list.getByRole("button")).toHaveCount(2);
  expect(searches).toEqual(["clay water filter"]);
  await expect(list.getByRole("button", { name: "Water Filter by HomeSpot HQ" })).toBeVisible();

  await list.getByRole("button", { name: "Water Filter by HomeSpot HQ" }).click();
  // The panel stays, to try another; the one on the slide is marked.
  await expect(list.getByRole("button", { name: "Water Filter by HomeSpot HQ" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(dialog.getByText("On the slide.", { exact: false })).toBeVisible();
  await expect(preview.locator("img.sd-image")).toHaveAttribute("src", /^blob:/);
  const credit = "\u201CWater Filter\u201D by HomeSpot HQ, CC BY 2.0";
  await expect(preview.locator(".sd-credit")).toHaveText(credit);
  await expect(form(page).getByText(`Credit: ${credit}`)).toBeVisible();
  await expect(form(page).getByRole("link", { name: "source" })).toHaveAttribute(
    "href",
    "https://www.flickr.com/photos/aaa",
  );
  // The slide already said what it shows, so that stays.
  await expect(form(page).getByLabel("Describe the picture")).toHaveValue("water filter");

  // Escape closes it, back to the button.
  await dialog.getByRole("textbox", { name: "Search for" }).press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(searchButton).toBeFocused();
  await expect(searchButton).toHaveAttribute("aria-expanded", "false");

  // Full picture: the credit moves to the band's right edge.
  await form(page).getByLabel("Layout").selectOption("photo");
  await expect(preview.locator(".sd-photo-band .sd-credit")).toHaveText(credit);

  // A picture of one's own isn't that work: the credit goes.
  await onSlide(page)
    .locator("input[type=file]")
    .setInputFiles({ name: "own.png", mimeType: "image/png", buffer: tinyPng });
  await expect(preview.locator(".sd-credit")).toHaveCount(0);
  await expect(form(page).getByText("Credit:")).toHaveCount(0);

  // Found again, then removed: the credit goes with the picture.
  await onSlide(page).getByRole("button", { name: "Search pictures" }).click();
  await dialog.getByRole("textbox", { name: "Search for" }).press("Enter");
  await dialog.getByRole("button", { name: "Clay Pot by Sita Rai" }).click();
  await expect(preview.locator(".sd-credit")).toHaveText("\u201CClay Pot\u201D by Sita Rai, CC BY 2.0");
  await onSlide(page).getByRole("button", { name: "Remove picture" }).click();
  await expect(preview.locator(".sd-credit")).toHaveCount(0);
  await expect(form(page).getByText("Credit:")).toHaveCount(0);

  // The credit is in the PowerPoint file too (the panel is still open from the last pick).
  await dialog.getByRole("textbox", { name: "Search for" }).press("Enter");
  await dialog.getByRole("button", { name: "Water Filter by HomeSpot HQ" }).click();
  await expect(preview.locator(".sd-credit")).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "PowerPoint" }).click(),
  ]);
  const slideXml = zipEntries(await readFile((await download.path())!), /^ppt\/slides\/slide\d+\.xml$/);
  expect(slideXml.some((xml) => xml.includes("HomeSpot HQ, CC BY 2.0"))).toBe(true);
});

test("a table slide and a timeline slide: written as lines in the form, drawn on the slide, and in PowerPoint", async ({
  page,
}) => {
  await startBlank(page);
  const preview = page.locator("main .sd-slide").first();

  await addSlide(page, "Table");
  await expect(preview).toHaveAttribute("data-layout", "table");
  await expect(preview.locator(".sd-note")).toHaveText("Add rows below: one a line, cells split with |.");
  await form(page).getByLabel("Slide title").fill("Solar or diesel");
  await expect(form(page).getByText("One row a line, cells split with |. The first row is the header.")).toBeVisible();
  await form(page)
    .getByLabel("Rows")
    .fill("Option | Cost a month | Built in\nSolar | Rs 3,000 | 3 months\nDiesel | Rs 900 | 1 month");
  const table = preview.getByRole("table");
  await expect(table.getByRole("columnheader")).toHaveText(["Option", "Cost a month", "Built in"]);
  await expect(table.locator("tbody td")).toHaveText(["Solar", "Rs 3,000", "3 months", "Diesel", "Rs 900", "1 month"]);
  // The column of money is aligned to the right; the words are not.
  await expect(table.locator("tbody tr").first().locator("td").nth(1)).toHaveCSS("text-align", "right");
  await expect(table.locator("tbody tr").first().locator("td").nth(0)).toHaveCSS("text-align", "left");
  await expect(form(page).getByText("show on the slide")).toHaveCount(0);
  await form(page)
    .getByLabel("Rows")
    .fill(Array.from({ length: 11 }, (_, row) => `Row ${row} | a | b | c | d | e | f`).join("\n"));
  await expect(form(page).getByText("Only the first 10 rows and 6 columns show on the slide.")).toBeVisible();
  await expect(table.locator("tbody tr")).toHaveCount(9);
  await expect(table.getByRole("columnheader")).toHaveCount(6);
  await form(page).getByLabel("Rows").fill("Option | Cost\nSolar | Rs 3,000");

  await addSlide(page, "Timeline");
  await expect(preview).toHaveAttribute("data-layout", "timeline");
  await form(page).getByLabel("Slide title").fill("Our plan");
  await expect(form(page).getByText("One step a line: when | what, e.g. Week 1 | Survey the villages.")).toBeVisible();
  await form(page)
    .getByLabel("Steps")
    .fill("Week 1 | Survey the villages\nWeek 2 | Build the prototype\nWeek 3 | Test it");
  const steps = preview.getByRole("list").locator("li");
  await expect(steps).toHaveCount(3);
  await expect(steps.nth(1)).toHaveText("Week 2Build the prototype");
  await form(page)
    .getByLabel("Steps")
    .fill(Array.from({ length: 8 }, (_, step) => `Week ${step + 1} | Do it`).join("\n"));
  await expect(form(page).getByText("Only the first 7 steps show on the slide.")).toBeVisible();
  await expect(steps).toHaveCount(7);
  await form(page)
    .getByLabel("Steps")
    .fill("Week 1 | Survey the villages\nWeek 2 | Build the prototype\nWeek 3 | Test it");

  await page.reload();
  await page
    .getByRole("navigation", { name: "Slides" })
    .getByRole("button", { name: /^Slide \d+: Our plan$/ })
    .click();
  await expect(page.locator("main .sd-slide").first().locator("li")).toHaveCount(3);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "PowerPoint" }).click(),
  ]);
  const xml = zipEntries(await readFile((await download.path())!), /^ppt\/slides\/slide\d+\.xml$/);
  const tableXml = xml.find((each) => each.includes("<a:tbl>"));
  expect(tableXml).toBeDefined();
  for (const text of ["Option", "Rs 3,000", "Solar"]) expect(tableXml).toContain(`<a:t>${text}</a:t>`);
  const timelineXml = xml.find((each) => each.includes("Build the prototype"));
  expect(timelineXml).toContain("<a:t>Week 3</a:t>");
  expect(timelineXml).toContain('prst="ellipse"');
});

test("on a phone, the pictures take the slide's place, and a pick goes back to the slide", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const searches: string[] = [];
  await mockOpenverse(page, searches);
  await startBlank(page);
  await addSlide(page, "Picture and text");
  await form(page).getByLabel("Describe the picture").fill("water filter");
  await onSlide(page).getByRole("button", { name: "Search pictures" }).click();
  const panel = page.getByRole("region", { name: "Search pictures" });
  await expect(panel).toBeVisible();
  await expect(page.locator("main")).toBeHidden();
  const box = await panel.boundingBox();
  expect(box!.width).toBeGreaterThan(360);
  await panel.getByRole("textbox", { name: "Search for" }).press("Enter");
  await panel.getByRole("button", { name: "Water Filter by HomeSpot HQ" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator("main .sd-slide img.sd-image")).toHaveAttribute("src", /^blob:/);
});

test("a picture search that hits Openverse's daily limit says so", async ({ page }) => {
  const searches: string[] = [];
  await mockOpenverse(page, searches, 429);
  await startBlank(page);
  await addSlide(page, "Full picture");
  await onSlide(page).getByRole("button", { name: "Search pictures" }).click();
  const dialog = page.getByRole("region", { name: "Search pictures" });
  await dialog.getByRole("textbox", { name: "Search for" }).fill("filter");
  await dialog.getByRole("button", { name: "Search", exact: true }).click();
  await expect(dialog.getByText(/10 searches a day from this network are used up/)).toBeVisible();
  expect(searches).toEqual(["filter"]);
});

test("several presentations: New starts another, the list shows both, and a deleted one comes back with Undo", async ({
  page,
}) => {
  await startBlank(page);
  await form(page).getByLabel("Slide title").fill("Solar power in Nepal");
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  const first = page.url();

  // No report in this browser: the defense slides still have nothing to show.
  await page.goto("/tools/project-docs/slides");
  await expect(page.getByRole("heading", { name: /Slides come from the report/ })).toBeVisible();

  // Back to the slides changes nothing; starting again makes another presentation, and this one stays.
  await page.goto(first);
  await expect.poll(() => slideNames(page)).toContain("Slide 1: Solar power in Nepal");
  await page.getByRole("button", { name: "New" }).click();
  await page.getByRole("button", { name: "Back to your slides" }).click();
  await expect.poll(() => slideNames(page)).toContain("Slide 1: Solar power in Nepal");
  await page.getByRole("button", { name: "New" }).click();
  await fillBlank(page);
  await expect(page).not.toHaveURL(first);
  await expect.poll(() => slideNames(page)).toEqual(["Slide 1: Untitled", "Slide 2: Untitled", "Slide 3: Thank you"]);
  await form(page).getByLabel("Slide title").fill("Agile in Nepal");
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();

  // The All menu: a + for a new one, the open one ticked and named as open, the editor still in view behind it.
  await page.getByRole("button", { name: "Your presentations" }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem").first()).toHaveAccessibleName("New presentation");
  await expect(menu.getByRole("menuitem")).toHaveText([
    "",
    /^Agile in Nepal/,
    /^Solar power in Nepal/,
    "See all presentations",
  ]);
  await expect(menu.getByRole("menuitem", { name: "Agile in Nepal, 3 slides, open now" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  // (The open menu hides the page from the accessibility tree, so this looks at what's drawn.)
  await expect(page.locator(".sd-hero").filter({ hasText: "Agile in Nepal" }).first()).toBeVisible();
  // Picking the other one opens it; the menu shows it as the open one next time.
  await menu.getByRole("menuitem", { name: /^Solar power in Nepal, 3 slides$/ }).click();
  await expect(page).toHaveURL(first);
  await expect(form(page).getByLabel("Slide title")).toHaveValue("Solar power in Nepal");
  await page.getByRole("button", { name: "Your presentations" }).click();
  await expect(menu.getByRole("menuitem", { name: "Solar power in Nepal, 3 slides, open now" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Your presentations" })).toBeFocused();

  // The list: the last edited first, each with its first slide.
  await toList(page);
  const list = page.getByRole("list", { name: "Your presentations" });
  await expect(list.getByRole("link")).toHaveText([/^Agile in Nepal/, /^Solar power in Nepal/]);
  await expect(list.getByRole("link", { name: /^Solar power in Nepal, 3 slides/ }).locator(".sd-hero")).toHaveText(
    "Solar power in Nepal",
  );

  // Deleting asks nothing, and Undo puts it back; both are kept across a reload.
  await page.getByRole("button", { name: "More for Solar power in Nepal" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(list.getByRole("link")).toHaveCount(1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(list.getByRole("link")).toHaveCount(2);
  await page.reload();
  await expect(list.getByRole("link")).toHaveCount(2);
  await list.getByRole("link", { name: /^Solar power in Nepal/ }).click();
  await expect(page).toHaveURL(first);
  await expect(form(page).getByLabel("Slide title")).toHaveValue("Solar power in Nepal");

  // A link to a presentation that isn't in this browser says so.
  await page.goto("/tools/slides?deck=not-here");
  await expect(page.getByText("This presentation isn’t in this browser.")).toBeVisible();
});

test("a presentation saved before there could be several is still there, in the list", async ({ page }) => {
  await page.goto("/tools/slides");
  await page.evaluate(async () => {
    const slide = (layout: string, title: string) => ({ id: crypto.randomUUID(), layout, title, points: [] });
    const old = {
      version: 1,
      updatedAt: new Date().toISOString(),
      slides: [slide("title", "Old seminar"), slide("end", "Thank you")],
    };
    await new Promise<void>((resolve, reject) => {
      const opened = indexedDB.open("papertrail-project-docs", 1);
      opened.onupgradeneeded = () => {
        opened.result.createObjectStore("drafts");
        opened.result.createObjectStore("images", { keyPath: "id" });
      };
      opened.onsuccess = () => {
        const transaction = opened.result.transaction("drafts", "readwrite");
        transaction.objectStore("drafts").put(old, "presentation");
        transaction.oncomplete = () => {
          opened.result.close();
          resolve();
        };
        transaction.onerror = () => reject(transaction.error);
      };
      opened.onerror = () => reject(opened.error);
    });
  });
  await page.reload();
  const list = page.getByRole("list", { name: "Your presentations" });
  await expect(list.getByRole("link")).toHaveText([/^Old seminar/]);
  await list.getByRole("link").click();
  await expect(form(page).getByLabel("Slide title")).toHaveValue("Old seminar");
  // Moved once: a reload lists it once still.
  await toList(page);
  await expect(list.getByRole("link")).toHaveCount(1);
  await page.reload();
  await expect(list.getByRole("link")).toHaveCount(1);
});

test("a style changes the whole deck's look, shows on the deck's own first slide, and is kept", async ({ page }) => {
  await startBlank(page);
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

test("a slide's points as dots, dashes, numbers or letters: on the slide, kept, and the style's marker until picked", async ({
  page,
}) => {
  await startBlank(page);
  await page
    .getByRole("navigation", { name: "Slides" })
    .getByRole("button", { name: /^Slide 2/ })
    .click();
  const slide = page.locator("main .sd-slide");
  const pointsAs = form(page).getByLabel("Points as");
  // Paper marks points with squares until the slide picks its own.
  await expect(pointsAs).toHaveValue("squares");
  await expect(slide).toHaveAttribute("data-points", "squares");
  await form(page)
    .getByLabel("Points", { exact: true })
    .fill("Panels on the roof\nA battery for the night\nA meter at each house");

  const marker = (at: number) =>
    slide
      .locator(".sd-points li")
      .nth(at)
      .evaluate((item) => getComputedStyle(item, "::before").content);
  await pointsAs.selectOption("numbers");
  await expect(slide).toHaveAttribute("data-points", "numbers");
  await expect.poll(() => marker(2)).toBe('counter(sd-point) "."');
  await pointsAs.selectOption("letters");
  await expect.poll(() => marker(0)).toBe('counter(sd-point, lower-alpha) "."');
  await pointsAs.selectOption("dots");
  await expect
    .poll(() =>
      slide
        .locator(".sd-points li")
        .first()
        .evaluate((item) => getComputedStyle(item, "::before").borderRadius),
    )
    .toBe("50%");

  // A picked style stays when the deck's style changes; the list beside shows it too.
  await page.getByRole("button", { name: "Theme" }).click();
  await page.getByRole("button", { name: "Editorial", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(slide).toHaveAttribute("data-points", "dots");
  await expect(page.getByRole("navigation", { name: "Slides" }).locator(".sd-slide").nth(1)).toHaveAttribute(
    "data-points",
    "dots",
  );
  // A slide that never picked follows the style: Editorial's dashes.
  await addSlide(page, "Points");
  await expect(form(page).getByLabel("Points as")).toHaveValue("dashes");

  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  await page.reload();
  await page
    .getByRole("navigation", { name: "Slides" })
    .getByRole("button", { name: /^Slide 2/ })
    .click();
  await expect(form(page).getByLabel("Points as")).toHaveValue("dots");
  // Not on layouts without a list of points.
  await form(page).getByLabel("Layout").selectOption({ label: "Big number" });
  await expect(form(page).getByLabel("Points as")).toHaveCount(0);
});

test("every style is shown on your own slides, and picking one there changes the deck", async ({ page }) => {
  await startBlank(page);
  await form(page).getByLabel("Slide title").fill("Solar power in Nepal");
  const preview = page.locator("main .sd-slide").first();
  await page.getByRole("button", { name: "Theme" }).click();
  await page.getByRole("button", { name: "See every style on your slides" }).click();
  const gallery = page.getByRole("dialog", { name: "Styles" });
  await expect(gallery).toBeVisible();
  // One row a style, each with three of the deck's slides (a title, a points and a closing slide).
  await expect(gallery.locator("button[aria-pressed]")).toHaveCount(8);
  await expect(gallery.locator("button[aria-pressed]").first().locator(".sd-slide")).toHaveCount(3);

  const chalk = gallery.getByRole("button", { name: "Chalk", exact: true });
  await chalk.click();
  await expect(chalk).toHaveAttribute("aria-pressed", "true");
  await expect(gallery).toBeVisible();
  await expect(preview).toHaveAttribute("data-style", "chalk");

  // Keyboard: a row takes focus with Tab and applies with Enter.
  const split = gallery.getByRole("button", { name: "Split", exact: true });
  await split.focus();
  await page.keyboard.press("Enter");
  await expect(split).toHaveAttribute("aria-pressed", "true");
  await expect(preview).toHaveAttribute("data-style", "split");

  await gallery.getByText("Dark", { exact: true }).click();
  await expect
    .poll(() => preview.evaluate((element) => getComputedStyle(element).getPropertyValue("--sd-paper").trim()))
    .not.toBe("#FFFFFF");
  await gallery.getByRole("button", { name: "Done" }).click();
  await expect(gallery).toBeHidden();
});

for (const [style, name] of [
  ["campus", "Campus"],
  ["minimal", "Minimal"],
  ["chalk", "Chalk"],
  ["split", "Split"],
] as const) {
  test(`the ${name} style can be picked, shows on the slide, and its PowerPoint downloads`, async ({ page }) => {
    await startBlank(page);
    await form(page).getByLabel("Slide title").fill("Solar power in Nepal");
    await page.getByRole("button", { name: "Theme" }).click();
    await page.getByRole("button", { name: name, exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator("main .sd-slide")).toHaveAttribute("data-style", style);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "PowerPoint" }).click(),
    ]);
    const bytes = await readFile((await download.path()) as string);
    // A .pptx is a zip, which starts with "PK".
    expect(bytes.subarray(0, 2).toString()).toBe("PK");
  });
}

const reply = `Here you go:
\`\`\`
@@ title
# Solar Power in Rural Nepal
- How micro-grids reach villages
@@ points
# Why it matters
- Many villages are far from the grid
> Talk about Jumla.
@@ stat
# Homes without power
= [check: a real figure]
- in the districts we looked at
@@ end
# Thank you
- Questions?
\`\`\``;

test("an edit made just before a reload is kept", async ({ page }) => {
  await startBlank(page);
  await form(page).getByLabel("Slide title").fill("Kept through a quick reload");
  // No waiting for "Saved": the reload comes inside the moment the save waits for.
  await page.reload();
  await expect(form(page).getByLabel("Slide title")).toHaveValue("Kept through a quick reload");
});

test("a structure starts with its titles in place", async ({ page }) => {
  await page.goto("/tools/slides");
  await pick(page, "Case study");
  await pick(page, "Fill it in myself");
  await expect
    .poll(() => slideNames(page))
    .toEqual([
      "Slide 1: Untitled",
      "Slide 2: Background",
      "Slide 3: The problem",
      "Slide 4: What they did",
      "Slide 5: The result",
      "Slide 6: What worked and what didn't",
      "Slide 7: Lessons",
      "Slide 8: Conclusion",
      "Slide 9: Thank you",
    ]);
  await expect(form(page).getByLabel("Layout")).toHaveValue("title");
});

test("your own AI writes the words: the prompt, its reply pasted back, and your names kept", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/tools/slides");
  // One question at a time, each with the focus, Enter to go on.
  await expect(page.getByRole("heading", { name: "What are you presenting?" })).toBeVisible();
  await pick(page, "Seminar or topic");
  await expect(page.getByRole("heading", { name: "How do you want to write it?" })).toBeVisible();
  await pick(page, "Write it with my AI");
  await expect(page.getByLabel("Topic", { exact: true })).toBeFocused();
  await page.keyboard.type("Solar power in rural Nepal");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Course or occasion")).toBeFocused();
  await expect(page.getByRole("button", { name: "Skip" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("How many slides")).toBeFocused();
  await expect(page.getByLabel("How many slides")).toHaveValue("11");
  await page.getByLabel("How many slides").fill("8");
  await page.getByText("Minimal", { exact: true }).click();
  await page.getByRole("button", { name: "Next" }).click();

  // The answers so far: each goes back to its step, and Esc goes back one.
  const answers = page.getByRole("list", { name: "Your answers" });
  await expect(answers.getByRole("button")).toHaveText([
    /Presenting\s*Seminar or topic/,
    /Writing\s*With my AI/,
    /Topic\s*Solar power in rural Nepal/,
    /Length\s*8 slides, minimal/,
  ]);
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("How many slides")).toHaveValue("8");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Copy the prompt and open your AI" })).toBeVisible();

  // The links open the AI with the prompt in its box; the prompt is copied too, and this tab waits for the reply.
  const claude = page.getByRole("link", { name: /^Claude/ });
  const href = decodeURIComponent((await claude.getAttribute("href")) ?? "");
  expect(href).toContain("https://claude.ai/new?q=");
  expect(href).toContain("Topic: Solar power in rural Nepal");
  expect(href).toContain("Slides: exactly 8");
  expect(href).toContain("At most 3 points a slide");
  await page.getByRole("button", { name: "Copy prompt only" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Topic: Solar power in rural Nepal");

  const box = page.getByLabel("Paste its reply here");
  await expect(box).toBeFocused();
  await box.fill("Sorry, I can't.");
  await expect(page.getByText(/No slides in that yet/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Use these slides" })).toBeDisabled();
  await box.fill(reply);
  await expect(page.getByText("4 slides found.")).toBeVisible();
  await page.getByRole("button", { name: "Use these slides" }).click();
  await expect
    .poll(() => slideNames(page))
    .toEqual([
      "Slide 1: Solar Power in Rural Nepal",
      "Slide 2: Why it matters",
      "Slide 3: Homes without power",
      "Slide 4: Thank you",
    ]);
  await expect(page).toHaveURL(/\?deck=/);

  // Names on the title slide go on to a new presentation made from another reply.
  await form(page).getByLabel("Presented by").fill("Sita Sharma (Roll no. 12)");
  await page.getByRole("button", { name: "New" }).click();
  await pick(page, "Seminar or topic");
  await pick(page, "Write it with my AI");
  await answersStep(page, "Skip");
  await answersStep(page, "Skip");
  await answersStep(page, "Next");
  await page.getByRole("button", { name: "I have its reply" }).click();
  await page.getByLabel("Paste its reply here").fill(reply.replace("Why it matters", "What we found"));
  await page.getByRole("button", { name: "Use these slides" }).click();
  await expect.poll(() => slideNames(page)).toContain("Slide 2: What we found");
  await page.getByRole("navigation", { name: "Slides" }).getByRole("button").first().click();
  await expect(form(page).getByLabel("Presented by")).toHaveValue("Sita Sharma (Roll no. 12)");
  const navigation = page.getByRole("navigation", { name: "Slides" });
  await navigation.getByRole("button", { name: "Slide 3: Homes without power" }).click();
  await expect(form(page).getByLabel("The number")).toHaveValue("[check: a real figure]");
});

test("the agent demo writes a seminar slide by slide, adds notes and a big number, and Undo takes each back", async ({
  page,
}) => {
  // Off in production unless the link asks for it.
  await page.goto("/tools/slides");
  await pick(page, "Blank");
  await expect(page.getByRole("button", { name: /^Write it with my AI/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Chat with the agent/ })).toHaveCount(0);

  await page.goto("/tools/slides?agent=demo");
  await pick(page, "Blank");
  await pick(page, "Chat with the agent");
  const agent = page.getByRole("region", { name: "Agent" });
  const navigation = page.getByRole("navigation", { name: "Slides" });
  await expect(agent).toBeVisible();
  expect(await slideNames(page)).toEqual(["Slide 1: Untitled", "Slide 2: Untitled", "Slide 3: Thank you"]);

  // Who presents stays on the title slide the agent writes.
  await navigation.getByRole("button", { name: "Slide 1: Untitled" }).click();
  await form(page).getByLabel("Presented by").fill("Sita Sharma");

  // A command the demo can't do only talks.
  await agent.getByLabel("Message the agent").fill("Make every slide shorter");
  await agent.getByLabel("Message the agent").press("Enter");
  await expect(agent.getByText(/only change the solar micro-grids seminar/)).toBeVisible();

  await agent.getByRole("button", { name: "Make a seminar on solar micro-grids in rural Nepal" }).click();
  // The slides land one at a time, before the reply is done.
  await expect.poll(() => slideNames(page), { timeout: 15_000 }).toContain("Slide 1: Solar Micro-grids in Rural Nepal");
  await expect(agent.getByRole("button", { name: "Undo" })).toHaveCount(0);
  await expect(agent.getByText("Wrote 11 slides.", { exact: false })).toBeVisible({ timeout: 30_000 });
  expect(await slideNames(page)).toHaveLength(11);
  expect((await slideNames(page)).at(-1)).toBe("Slide 11: Thank you");
  await navigation.getByRole("button", { name: "Slide 1: Solar Micro-grids in Rural Nepal" }).click();
  await expect(form(page).getByLabel("Presented by")).toHaveValue("Sita Sharma");

  // Closing the agent keeps the conversation: opened again, its Undo is still there.
  await agent.getByRole("button", { name: "Close the agent" }).click();
  await expect(agent).toBeHidden();
  await page.getByRole("button", { name: "Agent", exact: true }).click();
  await expect(agent.getByRole("button", { name: "Undo" })).toBeVisible();

  await agent.getByRole("button", { name: "Add a slide with one big number" }).click();
  await expect(agent.getByText("Added 1 slide.", { exact: false })).toBeVisible({ timeout: 15_000 });
  expect((await slideNames(page)).slice(-2)).toEqual(["Slide 11: Homes still off the grid", "Slide 12: Thank you"]);
  await agent.getByRole("button", { name: "Undo" }).last().click();
  await expect(agent.getByText("Undone: that slide is gone.")).toBeVisible();
  expect(await slideNames(page)).toHaveLength(11);

  await agent.getByRole("button", { name: "Add speaker notes" }).click();
  await expect(agent.getByText("Wrote notes on 11 slides.", { exact: false })).toBeVisible({ timeout: 30_000 });

  // Undo on the seminar brings back the deck from before it, notes and all gone.
  await agent.getByRole("button", { name: "Undo" }).first().click();
  await expect(agent.getByText("Undone: your slides are back as they were.")).toBeVisible();
  expect(await slideNames(page)).toEqual(["Slide 1: Untitled", "Slide 2: Untitled", "Slide 3: Thank you"]);

  // Stop keeps the slides already finished.
  await agent.getByRole("button", { name: "Make a seminar on solar micro-grids in rural Nepal" }).click();
  await expect.poll(() => slideNames(page), { timeout: 15_000 }).toContain("Slide 2: What we'll cover");
  await agent.getByRole("button", { name: "Stop" }).click();
  await expect(agent.getByText(/^Stopped\. The \d+ slides? I'd finished stay in\.$/)).toBeVisible();
  const kept = (await slideNames(page)).length;
  expect(kept).toBeGreaterThanOrEqual(2);
  expect(kept).toBeLessThan(11);
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  await page.reload();
  await expect.poll(async () => (await slideNames(page)).length).toBe(kept);
});

test("presenting on a phone: a swipe left goes on, a swipe right goes back", async ({ page }) => {
  await startBlank(page);
  await page.getByRole("button", { name: "Present", exact: true }).click();
  const show = page.getByRole("dialog", { name: "Presenting" });
  await expect(show.getByText("Slide 1 of 3")).toBeAttached();
  const swipe = (from: number, to: number) =>
    show.evaluate(
      (element, [x0, x1]) => {
        const at = (x: number) => new Touch({ identifier: 1, target: element, clientX: x, clientY: 300 });
        element.dispatchEvent(
          new TouchEvent("touchstart", { touches: [at(x0)], changedTouches: [at(x0)], bubbles: true }),
        );
        element.dispatchEvent(new TouchEvent("touchend", { touches: [], changedTouches: [at(x1)], bubbles: true }));
      },
      [from, to],
    );
  await swipe(600, 200);
  await expect(show.getByText("Slide 2 of 3")).toBeAttached();
  await swipe(200, 600);
  await expect(show.getByText("Slide 1 of 3")).toBeAttached();
  // A short drag isn't a swipe.
  await swipe(400, 380);
  await expect(show.getByText("Slide 1 of 3")).toBeAttached();
});

test("presenting: points one by one (P) come in with →, go with ←, and the choice is remembered", async ({ page }) => {
  await startBlank(page);
  await page.getByRole("navigation", { name: "Slides" }).getByRole("button").nth(1).click();
  await form(page).getByLabel("Points", { exact: true }).fill("Far from the grid\nDiesel is dear\nLights for study");

  await page.getByRole("navigation", { name: "Slides" }).getByRole("button").first().click();
  await page.getByRole("button", { name: "Present", exact: true }).click();
  const show = page.getByRole("dialog", { name: "Presenting" });
  await expect(show).toBeVisible();
  const build = show.getByRole("button", { name: /^Build points one by one/ });
  await expect(build).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("p");
  await expect(build).toHaveAttribute("aria-pressed", "true");

  const hidden = show.locator("ul.sd-points > li[data-build-hidden]");
  const live = show.getByText(/^Slide \d of \d$/);
  await page.keyboard.press("ArrowRight");
  await expect(live).toHaveText("Slide 2 of 3");
  await expect(hidden).toHaveCount(3);
  await page.keyboard.press("ArrowRight");
  await expect(hidden).toHaveCount(2);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(hidden).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(live).toHaveText("Slide 3 of 3");
  // Back onto the slide shows all its points; ← then takes them away one by one.
  await page.keyboard.press("ArrowLeft");
  await expect(live).toHaveText("Slide 2 of 3");
  await expect(hidden).toHaveCount(0);
  await page.keyboard.press("ArrowLeft");
  await expect(hidden).toHaveCount(1);

  await page.keyboard.press("Escape");
  await expect(show).toBeHidden();
  await page.getByRole("button", { name: "Present", exact: true }).click();
  await expect(show.getByRole("button", { name: /^Build points one by one/ })).toHaveAttribute("aria-pressed", "true");
});
