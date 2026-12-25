/*
 * Takes the share images that look like the page: a screenshot of the top of each main page and each catalog page
 * down to a subject (lib/seo/og-screenshots.ts says which), framed on a light card at 1200x630, stored in R2 at
 * og/<page path>.png. The pages' opengraph-image routes serve them (components/site/share-screenshot.ts).
 *
 *   bun scripts/og-screenshots.ts [--dry] [--out <dir>] [--limit <n>] [--chrome]
 *
 * GitHub Actions runs it after each production deploy (.github/workflows/og-screenshots.yml). Each run:
 *   1. reads SITE_URL/sitemap.xml for the pages (one request), the main pages first;
 *   2. opens each page once in headless Chromium, two at a time, light theme, 1440x900; a page that fails or times
 *      out is skipped, never retried, and keeps the screenshot it had;
 *   3. uploads each image over the one before it (no versions), until the run's files would pass
 *      screenshotBudgetBytes; past it, nothing more is uploaded and those pages' old screenshots are removed, so og/
 *      stays inside the space set aside for it;
 *   4. lists og/ and deletes every screenshot whose page wasn't in this run (a page that's gone).
 * The bucket client refuses any key outside og/ (lib/seo/og-bucket.ts), where the papers and notes are.
 *
 * Gentle on the live site: one page load per page, with link prefetches, analytics, error reporting and the PDFs in
 * frames blocked, so a run costs about as many server requests as it has pages (plus each page's own data calls).
 *
 * --dry      writes the images to --out (default: <temp>/hernehoraa-og) instead of R2; needs no R2 variables.
 * --limit n  only the first n pages. Not a dry run: the rest of og/ is deleted as gone, so use it on a test bucket.
 * --chrome   uses the installed Google Chrome instead of Playwright's Chromium (`bunx playwright install chromium`).
 *
 * Env: SITE_URL (default https://www.hernehoraa.com), and R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and
 * R2_BUCKET unless --dry. It doesn't load the app's env (lib/env) or touch the database.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

import { type Browser, type BrowserContext, chromium } from "@playwright/test";

import { screenshotBucketFromEnv } from "@/lib/seo/og-bucket";
import {
  screenshotBudget,
  screenshotKey,
  screenshotMainPaths,
  screenshotPagesFromSitemap,
} from "@/lib/seo/og-screenshots";

const { values: options } = parseArgs({
  options: {
    dry: { type: "boolean", default: false },
    out: { type: "string", default: join(tmpdir(), "hernehoraa-og") },
    limit: { type: "string" },
    chrome: { type: "boolean", default: false },
  },
});

const siteUrl = (process.env.SITE_URL || "https://www.hernehoraa.com").replace(/\/+$/, "");
const site = new URL(siteUrl);
const viewport = { width: 1440, height: 900 };
const imageSize = { width: 1200, height: 630 };
/** Pages photographed at once. */
const concurrency = 2;
/** One page's whole load, after which it's skipped. */
const pageTimeoutMs = 30_000;
/** How long to wait for the network to go quiet after the load event, at most. */
const settleTimeoutMs = 5_000;

// The site's preferences (lib/preferences.ts): the light theme, and the default catalog bar (no stored "nav").
const preferences = `try{localStorage.setItem("theme","light");localStorage.removeItem("nav")}catch(e){}`;
// Next's dev indicator and toasts, in case they show.
const hideOverlays = `nextjs-portal,[data-sonner-toaster],[data-nextjs-toast]{display:none!important}*{caret-color:transparent!important}`;
// Third-party hosts whose scripts and requests are page views or error reports, not the page.
const blockedHosts = /(^|\.)(umami\.is|sentry\.io|ingest\.sentry\.io|google-analytics\.com|googletagmanager\.com)$/;

const log = (message: string) => console.log(message);
const warn = (message: string) => console.log(process.env.GITHUB_ACTIONS ? `::warning::${message}` : message);

function fail(message: string): never {
  console.error(process.env.GITHUB_ACTIONS ? `::error::${message}` : message);
  process.exit(1);
}

async function readPages() {
  const response = await fetch(`${siteUrl}/sitemap.xml`, { signal: AbortSignal.timeout(pageTimeoutMs) }).catch(
    (error: unknown) => fail(`Couldn't read ${siteUrl}/sitemap.xml: ${String(error)}`),
  );
  if (!response.ok) fail(`Couldn't read ${siteUrl}/sitemap.xml: HTTP ${response.status}`);
  const pages = [...new Set([...screenshotMainPaths, ...screenshotPagesFromSitemap(await response.text())])];
  const limit = options.limit ? Number(options.limit) : undefined;
  if (limit !== undefined && !(Number.isInteger(limit) && limit > 0)) fail("--limit takes a whole number above 0.");
  return limit ? pages.slice(0, limit) : pages;
}

/**
 * A browser context that loads only the page itself: no link prefetches, analytics, error reports or service
 * worker, and no PDFs in the subject pages' frames (each is a /stored/ request to the server, then a download).
 */
async function pageContext(browser: Browser) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    colorScheme: "light",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  await context.addInitScript(preferences);
  await context.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = request.headers();
    const thirdParty = url.host !== site.host;
    // A frame's page (the PDF viewer): an empty one, so the frame stays blank.
    if (request.isNavigationRequest() && request.frame().parentFrame()) {
      return route.fulfill({ status: 200, contentType: "text/html", body: "" });
    }
    if (
      headers.rsc ||
      headers["next-router-prefetch"] ||
      (!thirdParty && url.pathname.startsWith("/_vercel/")) ||
      (thirdParty && (blockedHosts.test(url.hostname) || ["script", "xhr", "fetch"].includes(request.resourceType())))
    ) {
      return route.abort();
    }
    return route.continue();
  });
  return context;
}

/** The light card the screenshot sits on: grey, the page shrunk and framed, running off the bottom edge. */
function frameHtml(png: Buffer) {
  return `<!doctype html><html><body style="margin:0;width:${imageSize.width}px;height:${imageSize.height}px;overflow:hidden;background:#ebebe5">
<img src="data:image/png;base64,${png.toString("base64")}" style="position:absolute;left:96px;top:64px;width:1008px;display:block;border:1px solid #d6d6cf;box-shadow:0 1px 2px rgb(0 0 0 / 0.04),0 16px 40px -12px rgb(0 0 0 / 0.16)">
</body></html>`;
}

async function photograph(contexts: { page: BrowserContext; frame: BrowserContext }, path: string) {
  const page = await contexts.page.newPage();
  const frame = await contexts.frame.newPage();
  try {
    const response = await page.goto(`${siteUrl}${path}`, { waitUntil: "load", timeout: pageTimeoutMs });
    // A 404 or an error page isn't the page.
    if (!response?.ok()) throw new Error(`HTTP ${response?.status() ?? "no response"}`);
    await page.waitForLoadState("networkidle", { timeout: settleTimeoutMs }).catch(() => {});
    await page.addStyleTag({ content: hideOverlays });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const shot = await page.screenshot({ type: "png", animations: "disabled" });

    await frame.setContent(frameHtml(shot));
    await frame.locator("img").evaluate((img: HTMLImageElement) => img.decode());
    return new Uint8Array(await frame.screenshot({ type: "png" }));
  } finally {
    await Promise.all([page.close(), frame.close()]);
  }
}

async function main() {
  const bucket = options.dry ? null : screenshotBucketFromEnv(process.env);
  if (!options.dry && !bucket) {
    fail("Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET, or pass --dry.");
  }

  const pages = await readPages();
  log(`${pages.length} pages on ${siteUrl}${options.dry ? `, written to ${options.out}` : ""}`);

  const budget = screenshotBudget();
  const uploaded: string[] = [];
  const failed: string[] = [];
  const overBudget: string[] = [];
  const queue = [...pages];

  const browser = await chromium.launch(options.chrome ? { channel: "chrome" } : {});
  try {
    const contexts = { page: await pageContext(browser), frame: await browser.newContext({ viewport: imageSize }) };
    await Promise.all(
      Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
        for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
          const key = screenshotKey(path);
          // Past the budget once: the rest aren't uploaded (their old screenshots are deleted below).
          if (overBudget.length) {
            overBudget.push(key);
            continue;
          }
          let png: Uint8Array;
          try {
            png = await photograph(contexts, path);
          } catch (error) {
            failed.push(key);
            warn(`Skipped ${path}: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
            continue;
          }
          if (!budget.take(png.byteLength)) {
            overBudget.push(key);
            continue;
          }
          try {
            if (bucket) await bucket.put(key, png);
            else {
              const file = join(options.out, key);
              mkdirSync(dirname(file), { recursive: true });
              writeFileSync(file, png);
            }
            uploaded.push(key);
            log(`  ${key}  ${(png.byteLength / 1024).toFixed(0)} KB`);
          } catch (error) {
            failed.push(key);
            warn(`Couldn't store ${key}: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
      }),
    );
  } finally {
    await browser.close();
  }

  if (overBudget.length) {
    warn(
      `Stopped at the ${(budget.used / 1000 ** 2).toFixed(1)} MB screenshot budget: ${overBudget.length} pages not uploaded; they show their drawn card. Raise screenshotBudgetBytes (lib/seo/og-screenshots.ts) if there's room.`,
    );
  }

  // Deletes what this run doesn't keep: pages that are gone, and those past the budget. A page that failed keeps
  // the screenshot it had. Nothing is deleted if no page made it, which looks like a broken site, not an empty one.
  let deleted = 0;
  if (bucket && uploaded.length) {
    const keep = new Set([...uploaded, ...failed]);
    for (const key of await bucket.list()) {
      if (keep.has(key)) continue;
      try {
        await bucket.delete(key);
        deleted += 1;
        log(`  deleted ${key}`);
      } catch (error) {
        warn(error instanceof Error ? error.message : String(error));
      }
    }
  }

  log(
    `Pages ${pages.length} · ${options.dry ? "written" : "uploaded"} ${uploaded.length} · skipped ${failed.length} · over budget ${overBudget.length} · deleted ${deleted} · ${(budget.used / 1000 ** 2).toFixed(1)} MB`,
  );
}

await main();
