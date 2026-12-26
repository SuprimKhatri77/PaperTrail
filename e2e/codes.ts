import { type Browser, expect, type Page } from "@playwright/test";

import { adminState } from "./env";
import { fromMore } from "./start-screen";

/*
 * Paid codes for the writer's downloads (lib/codes): the admin makes one on /admin/codes, the student enters it in
 * the dialog that Save as PDF, and Word and Write with AI in the More menu, open.
 */

const documentLabels = { proposal: "Proposal", report: "Report", internship: "Internship report" } as const;
const tierLabels = { manual: "Manual", ai_prompt: "AI prompt" } as const;

/** A new code made by the admin, as the admin page shows it once. */
export async function makeCode(
  browser: Browser,
  kind: keyof typeof documentLabels,
  tier: keyof typeof tierLabels = "manual",
) {
  const context = await browser.newContext({ storageState: adminState });
  try {
    const page = await context.newPage();
    await page.goto("/admin/codes");
    // The form is in a drawer, opened from the title band.
    await page.getByRole("button", { name: "Make code" }).click();
    const drawer = page.getByRole("dialog", { name: "Make a code" });
    // The choices hide their native radios: their labels take the click, as in the other specs.
    await drawer.getByRole("group", { name: "Document" }).getByText(documentLabels[kind], { exact: true }).click();
    await drawer
      .getByRole("group", { name: "Tier" })
      .getByText(new RegExp(`^${tierLabels[tier]} ·`))
      .click();
    await drawer.getByLabel("Note").fill("e2e");
    await drawer.getByRole("button", { name: "Make code" }).click();
    const shown = drawer.getByText(/^HH-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    await expect(shown).toBeVisible();
    return (await shown.textContent())!;
  } finally {
    await context.close();
  }
}

/** Enters `code` in the code dialog that just opened and confirms it. */
export async function enterCode(page: Page, code: string, button: "Download" | "Get the prompt" = "Download") {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Code").fill(code);
  await dialog.getByRole("button", { name: button }).click();
}

/** Clicks a download button, enters `code` when the dialog asks, and waits for the file. */
/** Starts a download from the writer's More menu (`item`, e.g. "Download as Word") and enters the code it asks for. */
export async function downloadWithCode(page: Page, item: string, code: string) {
  const download = page.waitForEvent("download");
  await fromMore(page, item);
  await enterCode(page, code);
  return download;
}

/**
 * Each test as its own visitor: wrong codes are limited per visitor (lib/codes/request.ts) and the local Redis keeps
 * counting across runs, so specs that enter codes take a made-up address, as e2e/requests.e2e.ts does.
 */
export const ownVisitor = {
  extraHTTPHeaders: async ({}, provide: (headers: Record<string, string>) => Promise<void>) =>
    provide({ "x-real-ip": `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250) + 1).join(".")}` }),
};
