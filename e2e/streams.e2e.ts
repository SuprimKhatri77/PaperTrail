import { expect, type Page, test } from "@playwright/test";

import { adminState } from "./env";

/*
 * Classes 11 and 12 come in streams (the seed gives them Science, Management,
 * …). An admin manages a class's streams and ticks a subject's; the class page
 * groups subjects by stream, keeping the ones common to all in view.
 */

test.use({ storageState: adminState });

const shots = process.env.E2E_SHOTS;

async function shoot(page: Page, name: string) {
  if (!shots) return;
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: `${shots}/${name}-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function openClass(page: Page, name: string) {
  await page.goto("/admin/classes");
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}

test("streams: manage them, tick a subject's, and browse a class by stream", async ({ page }) => {
  const suffix = crypto.randomUUID().slice(0, 6);
  const streamName = `Arts ${suffix}`;
  const streams = page.locator("#streams");

  await openClass(page, "Class 11");
  await expect(streams.getByRole("row")).toHaveCount(7); // header + the seed's six

  // Add one: it goes last.
  await streams.getByLabel("Stream name").fill(streamName);
  await streams.getByRole("button", { name: "Add stream" }).click();
  await expect(page.getByText("Stream added")).toBeVisible();
  await expect(streams.getByRole("row").last()).toContainText(streamName);

  // Move it up one, past Hotel Management.
  await streams.getByRole("button", { name: `Move ${streamName} up` }).click();
  await expect(streams.getByRole("row").last()).toContainText("Hotel Management");
  // Saved once the arrows are back (they're disabled while it saves).
  await expect(streams.getByRole("button", { name: `Move ${streamName} down` })).toBeEnabled();
  await page.reload();
  await expect(streams.getByRole("row").last()).toContainText("Hotel Management");

  // Rename it.
  const row = streams.getByRole("row").filter({ hasText: streamName });
  await row.getByRole("button", { name: "Rename" }).click();
  await streams.getByLabel("Name", { exact: true }).fill(`Fine ${streamName}`);
  await streams.getByLabel("Name", { exact: true }).press("Enter");
  await expect(streams.getByRole("row").filter({ hasText: `Fine ${streamName}` })).toBeVisible();

  // A subject in Science and Management, and one common to all streams.
  async function addSubject(name: string, picks: string[]) {
    await openClass(page, "Class 11");
    await page.getByRole("link", { name: "Add subject" }).first().click();
    await expect(page).toHaveURL(/\/subjects\/new$/);
    await expect(page.getByRole("heading", { name: "Add a subject", level: 1 })).toBeVisible();
    const form = page.locator("form").filter({ visible: true });
    await form.getByLabel("Name", { exact: true }).fill(name);
    // The native box is visually hidden behind the drawn one, so click the label as a person would.
    for (const pick of picks) {
      await form
        .locator("label")
        .filter({ hasText: new RegExp(`^${pick}$`) })
        .click();
      await expect(form.getByRole("checkbox", { name: pick, exact: true })).toBeChecked();
    }
    await form.getByRole("button", { name: "Add subject" }).click();
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  }
  await addSubject(`Maths ${suffix}`, ["Science", "Management"]);
  await expect(page.getByText("Science", { exact: true }).first()).toBeVisible();
  await addSubject(`English ${suffix}`, []);
  await expect(page.getByText("Common to all streams").first()).toBeVisible();

  await openClass(page, "Class 11");
  const subjects = page.locator("#subjects");
  await expect(subjects.getByRole("row").filter({ hasText: `Maths ${suffix}` })).toContainText("Science, Management");
  await expect(subjects.getByRole("row").filter({ hasText: `English ${suffix}` })).toContainText("Common");
  await shoot(page, "admin-class");

  // The class page: a band per stream, Maths in both, English in the common band.
  await page.goto("/class/class-11");
  await expect(page.getByText("7 streams")).toBeVisible();
  const table = page.locator("table");
  await expect(table.getByRole("link", { name: `Maths ${suffix}` })).toHaveCount(2);
  await expect(table.getByRole("link", { name: `English ${suffix}` })).toHaveCount(1);
  await expect(table.getByText("Common to all streams")).toBeVisible();
  await shoot(page, "class-page");

  // Picking Management keeps the common subjects in view.
  await page.goto("/class/class-11?group=management");
  await expect(table.getByRole("link", { name: `Maths ${suffix}` })).toHaveCount(1);
  await expect(table.getByRole("link", { name: `English ${suffix}` })).toHaveCount(1);
  await expect(table.getByText("Science", { exact: true })).toHaveCount(0);
  await shoot(page, "class-page-management");

  // The subject page names its streams.
  await table.getByRole("link", { name: `Maths ${suffix}` }).click();
  await expect(page.getByRole("heading", { name: `Maths ${suffix}`, level: 1 })).toBeVisible();
  await expect(page.getByText("Management", { exact: true }).first()).toBeVisible();
  await shoot(page, "subject-page");

  // Deleting a stream keeps its subjects.
  await openClass(page, "Class 11");
  await streams
    .getByRole("row")
    .filter({ hasText: `Fine ${streamName}` })
    .getByRole("button", { name: "Delete" })
    .click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(streams.getByRole("row").filter({ hasText: `Fine ${streamName}` })).toHaveCount(0);
  await expect(page.locator("#subjects").getByRole("link", { name: `Maths ${suffix}` })).toBeVisible();
});

test("a class without streams keeps its plain subject list", async ({ page }) => {
  await page.goto("/class/class-10");
  await expect(page.getByText(/streams?$/)).toHaveCount(0);
  await expect(page.getByText("Common to all streams")).toHaveCount(0);
});
