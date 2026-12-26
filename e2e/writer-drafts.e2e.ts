import { expect as baseExpect, type Page, test } from "@playwright/test";
import { choose, startWriting } from "./start-screen";

/*
 * The writer keeps several proposals and reports in the browser: a list of them, New that keeps the open one, and
 * Delete with Undo. Drafts saved before there could be several (one per kind) move into the list once.
 */

const expect = baseExpect.configure({ timeout: 15_000 });

const saved = (page: Page) => expect(page.getByText("Saved in this browser")).toBeVisible();

/** Starts a draft from the start panel's outline (a proposal's, or "Final project report") and titles it. */
async function startDraft(page: Page, outline: string, title: string) {
  await choose(page, outline);
  await startWriting(page);
  await page.getByLabel("Project title").fill(title);
  await saved(page);
}

/** The keys saved in the writer's database. */
const keys = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const opened = indexedDB.open("papertrail-project-docs", 1);
        opened.onsuccess = () => {
          const request = opened.result.transaction("drafts").objectStore("drafts").getAllKeys();
          request.onsuccess = () => {
            opened.result.close();
            resolve((request.result as string[]).sort());
          };
          request.onerror = () => reject(request.error);
        };
        opened.onerror = () => reject(opened.error);
      }),
  );

test("drafts from before there could be several are listed once, each with its slides", async ({ page }) => {
  // Made now, then put back where the version before kept them: the proposal under "current", the report under
  // "report", its slides under "slides", and the kind open last.
  await page.goto("/tools/project-docs");
  await startDraft(page, "Approved minor project", "Old proposal");
  await page.getByRole("tab", { name: "Report" }).click();
  await startDraft(page, "Final project report", "Old report");
  await page.getByRole("button", { name: "Slides" }).click();
  await expect(page).toHaveURL(/\/tools\/project-docs\/slides\?report=/);
  await expect(page.getByRole("status").getByText("Saved in this browser")).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const opened = indexedDB.open("papertrail-project-docs", 1);
        opened.onsuccess = () => {
          const transaction = opened.result.transaction("drafts", "readwrite");
          const store = transaction.objectStore("drafts");
          const all = store.openCursor();
          all.onsuccess = () => {
            const cursor = all.result;
            if (!cursor) return;
            const key = String(cursor.key);
            const value = cursor.value as { kind?: string };
            if (key.startsWith("draft:")) store.put(value, value.kind === "report" ? "report" : "current");
            if (key.startsWith("slides:")) store.put(value, "slides");
            if (key.startsWith("draft:") || key.startsWith("slides:")) cursor.delete();
            cursor.continue();
          };
          store.put("report", "last-kind");
          transaction.oncomplete = () => {
            opened.result.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
        opened.onerror = () => reject(opened.error);
      }),
  );
  expect(await keys(page)).toEqual(["current", "last-kind", "report", "slides"]);

  await page.goto("/tools/project-docs");
  await expect(page.getByRole("heading", { name: "Your drafts" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Proposals" }).getByRole("button", { name: /, proposal$/ })).toHaveText([
    /Old proposal/,
  ]);
  const reports = page.getByRole("list", { name: "Reports" });
  await expect(reports.getByRole("button", { name: /, report$/ })).toHaveText([/Old report/]);
  // Copied, and kept where they were for a tab of the old version that may still be open.
  const after = [
    "current",
    "draft:proposal",
    "draft:report",
    "last-kind",
    "moved",
    "report",
    "slides",
    "slides:report",
  ];
  expect(await keys(page)).toEqual(after);

  // Moved once: a reload lists each once still; the report opens with its slides.
  await page.reload();
  await expect(reports.getByRole("button", { name: /, report$/ })).toHaveCount(1);
  await reports.getByRole("button", { name: "Old report, report" }).click();
  await expect(page.getByLabel("Project title")).toHaveValue("Old report");
  await expect(page).toHaveURL(/\?draft=report$/);
  await page.getByRole("button", { name: "Slides" }).click();
  await expect(page).toHaveURL(/\/slides\?report=report$/);
  await expect(
    page.getByRole("navigation", { name: "Slides" }).getByRole("button", { name: /^Slide 1: Old report/ }),
  ).toBeVisible();
  expect(await keys(page)).toEqual(after);

  // A tab of the old version saves the proposal again: that goes into the same draft, not a new one.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const opened = indexedDB.open("papertrail-project-docs", 1);
        opened.onsuccess = () => {
          const transaction = opened.result.transaction("drafts", "readwrite");
          const store = transaction.objectStore("drafts");
          const read = store.get("current");
          read.onsuccess = () => {
            const doc = read.result as { updatedAt: string; details: { title: string } };
            store.put(
              {
                ...doc,
                updatedAt: new Date(Date.now() + 60_000).toISOString(),
                details: { ...doc.details, title: "Old proposal, saved again" },
              },
              "current",
            );
          };
          transaction.oncomplete = () => {
            opened.result.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
        opened.onerror = () => reject(opened.error);
      }),
  );
  await page.goto("/tools/project-docs");
  await expect(page.getByRole("list", { name: "Proposals" }).getByRole("button", { name: /, proposal$/ })).toHaveText([
    /Old proposal, saved again/,
  ]);
  expect(await keys(page)).toEqual(after);
});

test("Undo brings back the draft as it was saved, even when another tab changed it after the list showed", async ({
  page,
  context,
}) => {
  await page.goto("/tools/project-docs");
  await startDraft(page, "Approved minor project", "Shared proposal");
  const address = page.url();
  await page.getByRole("button", { name: "Drafts" }).click();
  await expect(page.getByRole("button", { name: "Shared proposal, proposal" })).toBeVisible();

  const other = await context.newPage();
  await other.goto(address);
  await other.getByLabel("Project title").fill("Shared proposal, changed in the other tab");
  await saved(other);
  await other.close();

  await page.getByRole("button", { name: "More for Shared proposal" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Deleted “Shared proposal”" });
  await toast.hover();
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Shared proposal, changed in the other tab, proposal" })).toBeVisible();
});

test("back from a report's slides, the address names the report again, so a reload keeps it", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await startDraft(page, "Final project report", "Report with slides");
  const address = page.url();
  await page.getByRole("button", { name: "Slides" }).click();
  await expect(page).toHaveURL(/\/slides\?report=/);
  await page.getByRole("link", { name: "Back to the report" }).click();
  await expect(page.getByLabel("Project title")).toHaveValue("Report with slides");
  await expect(page).toHaveURL(address);
  await page.reload();
  await expect(page.getByLabel("Project title")).toHaveValue("Report with slides");
});

test("several proposals: New keeps the open one, the list opens each, Delete has an Undo", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await startDraft(page, "Approved minor project", "First proposal");
  const first = page.url();
  expect(first).toMatch(/\?draft=[\w-]+$/);

  // New starts another from this one's cover; this one stays.
  await page.getByRole("button", { name: "New" }).click();
  await page.getByRole("button", { name: "Start it" }).click();
  await expect(page.getByLabel("Project title")).toHaveValue("");
  await page.getByLabel("Project title").fill("Second proposal");
  await saved(page);
  expect(page.url()).not.toBe(first);

  // The list, the last edited first; each opens, and a reload keeps the one open.
  await page.getByRole("button", { name: "Drafts" }).click();
  const proposals = page.getByRole("list", { name: "Proposals" }).getByRole("button", { name: /, proposal$/ });
  await expect(proposals).toHaveText([/Second proposal/, /First proposal/]);
  await page.getByRole("button", { name: "First proposal, proposal" }).click();
  await expect(page.getByLabel("Project title")).toHaveValue("First proposal");
  expect(page.url()).toBe(first);
  await page.reload();
  await expect(page.getByLabel("Project title")).toHaveValue("First proposal");

  // Delete from the list, then Undo.
  await page.getByRole("button", { name: "Drafts" }).click();
  await page.getByRole("button", { name: "More for Second proposal" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(proposals).toHaveText([/First proposal/]);
  const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Deleted “Second proposal”" });
  await toast.hover();
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(proposals).toHaveText([/Second proposal/, /First proposal/]);

  // Delete the open one from its menu, with what was typed a moment ago; Undo brings that back too.
  await page.getByRole("button", { name: "Second proposal, proposal" }).click();
  await page.getByLabel("Project title").fill("Second proposal, edited");
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Delete this proposal" }).click();
  await expect(page.getByRole("heading", { name: "Your drafts" })).toBeVisible();
  await expect(proposals).toHaveText([/First proposal/]);
  await page.reload();
  await expect(proposals).toHaveText([/First proposal/]);
  // The toast went with the reload: this time, delete from the list and keep it deleted.
  await page.getByRole("button", { name: "More for First proposal" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  // None left: the start panel.
  await expect(page.getByRole("heading", { name: "Kun university?" })).toBeVisible();
  expect((await keys(page)).filter((key) => key.startsWith("draft:"))).toEqual([]);

  // A link to a draft that isn't in this browser says so.
  await page.goto("/tools/project-docs?draft=not-here");
  await expect(page.getByText("That draft isn't in this browser any more.")).toBeVisible();
});

test("Undo after deleting the open draft brings back what was typed a moment before", async ({ page }) => {
  await page.goto("/tools/project-docs");
  await startDraft(page, "Approved minor project", "Kept proposal");
  await page.getByRole("button", { name: "New" }).click();
  await page.getByRole("button", { name: "Start it" }).click();
  await page.getByLabel("Project title").fill("Typed just now");
  // No waiting for the save: Delete comes inside the moment it waits for.
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Delete this proposal" }).click();
  const proposals = page.getByRole("list", { name: "Proposals" }).getByRole("button", { name: /, proposal$/ });
  await expect(proposals).toHaveText([/Kept proposal/]);
  const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Deleted “Typed just now”" });
  await toast.hover();
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(proposals).toHaveText([/Typed just now/, /Kept proposal/]);
  // And it stays: the save that was waiting didn't write it again after the delete, nor drop it after the Undo.
  await page.reload();
  await expect(proposals).toHaveText([/Typed just now/, /Kept proposal/]);
});
