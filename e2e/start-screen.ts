import type { Locator, Page } from "@playwright/test";

/*
 * The writer's start screen asks one question at a time (components/project-docs/start-screen.tsx): a tile clicked
 * moves on to the next question, Next and Back move by hand. These step through it the way a student does.
 */

const MAX_STEPS = 5;

async function shows(locator: Locator) {
  return locator
    .first()
    .waitFor({ state: "visible", timeout: 600 })
    .then(() => true)
    .catch(() => false);
}

async function nextQuestion(page: Page) {
  await page.getByRole("button", { name: "Next", exact: true }).click();
}

/** Goes on with Next until the question whose group is named `label` ("University", "Program", "Start from", …). */
export async function toQuestion(page: Page, label: string) {
  const group = page.getByRole("group", { name: label, exact: true });
  for (let step = 0; step < MAX_STEPS; step++) {
    if (await shows(group)) return group;
    await nextQuestion(page);
  }
  throw new Error(`The start screen never asked "${label}"`);
}

/** Picks the tile showing `text`, going on to its question first. */
export async function choose(page: Page, text: string) {
  const tile = page.locator("form label").getByText(text, { exact: true });
  for (let step = 0; step < MAX_STEPS; step++) {
    if (await shows(tile)) return tile.first().click();
    await nextQuestion(page);
  }
  throw new Error(`No "${text}" on the start screen`);
}

/** Picks a format: the university, then its program (asked only when it has more than one). */
export async function pickFormat(page: Page, university: string, program: string) {
  await choose(page, university);
  const programs = page.getByRole("group", { name: "Program", exact: true });
  // The program question slides in after a tick; a university with one program skips it.
  if (await shows(programs)) await choose(page, program);
}

/** Goes on through the questions left and starts writing. */
export async function startWriting(page: Page) {
  const start = page.getByRole("button", { name: "Start writing" });
  for (let step = 0; step < MAX_STEPS; step++) {
    if (await shows(start)) return start.click();
    await nextQuestion(page);
  }
  throw new Error("The start screen never offered Start writing");
}

/**
 * Picks an item from the writer's More menu (Write with AI, Make defense slides, Download as Word, the draft's own
 * actions): everything in the top bar but the kind, the format and Save as PDF sits there.
 */
export async function fromMore(page: Page, item: string | RegExp) {
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: item }).click();
}
