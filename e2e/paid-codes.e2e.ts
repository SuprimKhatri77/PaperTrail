import { readFile } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";

import { expect, type Page, test } from "@playwright/test";

import { readZip } from "../lib/project-docs/stored-zip";
import { adminState } from "./env";
import { downloadWithCode, enterCode, makeCode, ownVisitor } from "./codes";
import { fromMore, startWriting } from "./start-screen";

test.use(ownVisitor);

/*
 * Paid codes (lib/codes): writing and the preview are free, with a watermark on the pages; downloads ask for the
 * draft's code, checked on the server. These specs run on localhost, which isn't the live site, so every Word file
 * carries the staging stamp, as staging's do.
 */

async function startProposal(page: Page, title: string) {
  await page.goto("/tools/project-docs");
  await startWriting(page);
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
  const mark = firstPage.locator("[data-pd-mark]");
  await expect
    .poll(() => mark.evaluate((node) => getComputedStyle(node).backgroundImage))
    .toContain("Hernehoraa%20preview");
  // A stylesheet can't hide it (its styles are inline and !important), and a deleted one comes back.
  await page.addStyleTag({ content: "[data-pd-mark] { display: none !important; background: none !important; }" });
  expect(await mark.evaluate((node) => getComputedStyle(node).display)).toBe("block");
  await mark.evaluate((node) => node.remove());
  await expect(mark).toHaveCount(1);
  await mark.evaluate((node) => node.style.setProperty("opacity", "0", "important"));
  await expect.poll(() => mark.evaluate((node) => getComputedStyle(node).opacity)).toBe("1");
  // The browser's own print gets a pointer to the writer's buttons, not the pages.
  await page.emulateMedia({ media: "print" });
  await expect(firstPage).toBeHidden();
  await page.emulateMedia({ media: "screen" });

  // A script that copies the pages out, strips their watermarks and prints the copy gets blank pages, each with a
  // joke (the proposal's own first) and pointing at the pricing. A stylesheet added to undo it loses, and deleting the rules
  // brings them back.
  await page.evaluate(() => {
    const pages = document.querySelector(".pd-preview .pagedjs_pages")!.cloneNode(true) as HTMLElement;
    pages.querySelectorAll("[data-pd-mark]").forEach((mark) => mark.remove());
    const host = Object.assign(document.createElement("div"), { id: "pd-print-host" });
    host.append(pages);
    document.body.append(host);
    document.documentElement.classList.add("pd-printing");
  });
  const copied = page.locator("#pd-print-host .pagedjs_page").first();
  const printedAs = () =>
    copied.evaluate((node) => ({
      text: getComputedStyle(node.querySelector(".pagedjs_area p, .pagedjs_area h1, .pagedjs_area h2")!).visibility,
      note: getComputedStyle(node, "::after").content,
    }));
  await page.emulateMedia({ media: "print" });
  await expect(copied).toBeVisible();
  const printed = await printedAs();
  expect(printed.text).toBe("hidden");
  expect(printed.note).toContain("Feasibility study:");
  expect(printed.note).toContain("Get the clean PDF at hernehoraa.com/pricing");
  // Each page carries its own joke, so pages a script puts in wrappers of their own don't all get the first one.
  expect(
    await page.evaluate(() => {
      const [first, second] = document.querySelectorAll<HTMLElement>("#pd-print-host .pagedjs_page");
      const wrap = document.createElement("div");
      second!.replaceWith(wrap);
      wrap.append(second!);
      return getComputedStyle(second!, "::after").content === getComputedStyle(first!, "::after").content;
    }),
  ).toBe(false);
  // With the page's joke stripped off, the general ones show.
  await copied.evaluate((node) => node.removeAttribute("data-pd-joke"));
  expect((await printedAs()).note).toContain("Chorne horaa???");
  await page.addStyleTag({ content: "@media print { * { visibility: visible !important; } }" });
  expect((await printedAs()).text).toBe("hidden");
  await page.evaluate(() => {
    for (const style of document.querySelectorAll("style"))
      if (style.textContent?.includes("pd-print-guard")) style.remove();
  });
  await expect.poll(async () => (await printedAs()).text).toBe("hidden");
  // Forcing it back in inline styles (which do beat the layer) still draws nothing: the page's sheet isn't drawn,
  // and a white cover with the joke sits over the page, out of reach of inline styles.
  await copied.evaluate((node) =>
    node
      .querySelectorAll<HTMLElement>("*")
      .forEach((element) => element.style.setProperty("visibility", "visible", "important")),
  );
  expect(
    await copied.evaluate((node) => ({
      sheet: getComputedStyle(node.firstElementChild!).contentVisibility,
      cover: getComputedStyle(node, "::after").backgroundColor,
    })),
  ).toEqual({ sheet: "hidden", cover: "rgb(255, 255, 255)" });
  await page.emulateMedia({ media: "screen" });
  // On screen nothing changes.
  expect(
    await firstPage.evaluate(
      (node) => getComputedStyle(node.querySelector(".pagedjs_area p, .pagedjs_area h1, .pagedjs_area h2")!).visibility,
    ),
  ).toBe("visible");
  await page.evaluate(() => {
    document.querySelector("#pd-print-host")?.remove();
    document.documentElement.classList.remove("pd-printing");
  });

  // A code that doesn't exist, then a report's code for this proposal: both refused in the dialog.
  await fromMore(page, "Download as Word");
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
  const [again] = await Promise.all([page.waitForEvent("download"), fromMore(page, "Download as Word")]);
  expect(again.suggestedFilename()).toBe("campus-lost-and-found-proposal.docx");
});

test("a Manual code doesn't open Write with AI, and a cancelled code stops downloading", async ({ page, browser }) => {
  await startProposal(page, "Smart Queue");
  const code = await makeCode(browser, "proposal");

  await fromMore(page, "Write with AI");
  await page.getByRole("menuitem", { name: "Enter your code" }).click();
  await enterCode(page, code, "Get the prompt");
  await expect(page.getByRole("dialog")).toContainText("Write with AI comes with the AI prompt code.");
  await page.keyboard.press("Escape");

  await downloadWithCode(page, "Download as Word", code);

  // The admin sees it used once, on one device, and cancels it.
  const admin = await browser.newContext({ storageState: adminState });
  const adminPage = await admin.newPage();
  await adminPage.goto("/admin/codes");
  const row = adminPage.getByRole("row").filter({ hasText: code.slice(-4) });
  await expect(row).toContainText("1 / 10");
  await expect(row).toContainText("1 / 2");
  // The download tied it to this proposal; "Reset project" unties it (for "belongs to another project" when it's theirs).
  await row.getByRole("button", { name: "Reset project" }).click();
  await expect(adminPage.locator("[data-sonner-toast]").filter({ hasText: "Project reset" })).toBeVisible();
  await expect(row.getByRole("button", { name: "Reset project" })).toHaveCount(0);
  await row.getByRole("button", { name: "Cancel" }).click();
  await expect(row).toContainText("Cancelled");
  await admin.close();

  await fromMore(page, "Download as Word");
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
  await expect(manual).toContainText("Rs 349per report");
  await expect(aiPrompt).toContainText("Rs 499");
  await page.getByRole("group", { name: "Price for" }).getByText("Proposal").click();
  // Picked, after coming from the home page and its own switch (still in the document, hidden).
  await expect(page.getByRole("radio", { name: "Proposal" })).toBeChecked();
  await expect(manual).toContainText("Rs 199per proposal");
  await expect(aiPrompt).toContainText("Rs 299");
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
  // The card's button opens a WhatsApp chat, the message naming the document, tier and price.
  const get = aiPrompt.getByRole("link", { name: "Get this code" });
  await expect(get).toHaveAttribute("target", "_blank");
  const href = new URL((await get.getAttribute("href"))!);
  expect(href.origin + href.pathname).toBe("https://wa.me/suprim77");
  expect(href.searchParams.get("text")).toBe(
    "Hi Hernehoraa! I'd like a code for the AI prompt plan for my proposal (Rs 299). How do I pay?",
  );
});

test("the WhatsApp button opens a card with our WhatsApp and a chat link", async ({ page }) => {
  await page.goto("/pricing");
  await page.getByRole("button", { name: "Message us on WhatsApp" }).click();
  const card = page.getByRole("dialog");
  await expect(card).toContainText("@suprim77");
  const open = card.getByRole("link", { name: "Open WhatsApp" });
  await expect(open).toHaveAttribute("href", /^https:\/\/wa\.me\/suprim77\?text=/);
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
});

test("the admin makes codes from a drawer, and a code made isn't lost by closing it", async ({ browser }) => {
  const admin = await browser.newContext({ storageState: adminState });
  const page = await admin.newPage();
  await page.goto("/admin/codes");
  await page.getByRole("button", { name: "Make code" }).click();
  const drawer = page.getByRole("dialog", { name: "Make a code" });
  await drawer
    .getByRole("group", { name: "Tier" })
    .getByText(/^AI prompt ·/)
    .click();
  await expect(drawer).toContainText("Report · AI prompt");
  await drawer.getByLabel("Note").fill("e2e drawer");
  await drawer.getByRole("button", { name: "Make code" }).click();
  const shown = drawer.getByText(/^HH-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  const code = (await shown.textContent())!;

  // The list behind it has the new row.
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(page.getByRole("row").filter({ hasText: code.slice(-4) })).toContainText("e2e drawer");

  // Closed by accident: opening it again still shows the code, which can't be shown anywhere else.
  await page.getByRole("button", { name: "Make code" }).click();
  await expect(drawer.getByText(code, { exact: true })).toBeVisible();

  // "Make another" starts a new form, which stays a form when the drawer is opened again.
  await drawer.getByRole("button", { name: "Make another" }).click();
  await expect(drawer.getByLabel("Note")).toHaveValue("");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Make code" }).click();
  await expect(drawer.getByLabel("Note")).toBeVisible();
  await admin.close();
});
