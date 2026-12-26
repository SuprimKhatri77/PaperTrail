/*
 * Share images that are screenshots of the page: after each production deploy, scripts/og-screenshots.ts (run by
 * .github/workflows/og-screenshots.yml) photographs the top of the main pages and the catalog pages down to a
 * subject, frames each on a light card and stores it in R2 at one fixed key per page, overwritten on every run. The
 * pages' opengraph-image routes serve that file, and their drawn card while there is none
 * (components/site/share-screenshot.ts). Papers, notes and syllabi keep their drawn card.
 *
 * Plain functions with no imports, shared by the script (which runs outside Next, without lib/env) and the routes.
 */

/** Every screenshot lives under this prefix, and the script touches nothing outside it. */
export const screenshotPrefix = "og/";

/**
 * Space set aside in R2 for the screenshots. The upload cap (lib/storage/quota.ts) counts it as stored, since the
 * screenshots have no database rows to add up, and the script stops uploading once a run's files pass it.
 */
export const screenshotBudgetBytes = 100 * 1000 ** 2;

/** The main pages that get a screenshot, besides the catalog's. */
export const screenshotMainPaths = [
  "/",
  "/proposal-report",
  "/slides",
  "/tools/slides",
  "/tools",
  "/tools/compress-image",
  "/tools/resize-image",
  "/tools/crop-image",
  "/tools/convert-image",
  "/tools/image-to-pdf",
  "/tools/merge-pdf",
  "/tools/merge-images",
  "/tools/compress-pdf",
  "/pricing",
  "/universities",
  "/classes",
  "/papers",
] as const;

const segment = /^[a-z0-9][a-z0-9-]*$/;

/** A page's path without its query, hash or trailing slash, or null if it isn't a plain path of slugs. */
function cleanPath(path: string) {
  if (!path.startsWith("/")) return null;
  const bare = path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (bare === "/") return bare;
  const parts = bare.split("/").slice(1);
  return parts.every((part) => segment.test(part)) ? bare : null;
}

/**
 * Whether a page gets a screenshot: a main page, a university, program, term or subject page (/u/… up to four
 * segments), or a class or a class's subject (/class/… up to two). A paper or note (one segment more) doesn't.
 */
export function isScreenshotPage(path: string) {
  const clean = cleanPath(path);
  if (!clean) return false;
  if ((screenshotMainPaths as readonly string[]).includes(clean)) return true;
  const [root, ...rest] = clean.split("/").slice(1);
  if (root === "u") return rest.length >= 1 && rest.length <= 4;
  if (root === "class") return rest.length >= 1 && rest.length <= 2;
  return false;
}

/** The paths in a sitemap (app/sitemap.ts) that get a screenshot, once each, in the sitemap's order. */
export function screenshotPagesFromSitemap(xml: string) {
  const paths = new Set<string>();
  for (const [, loc] of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
    let path: string;
    try {
      path = new URL(loc.replace(/&amp;/g, "&")).pathname;
    } catch {
      continue;
    }
    const clean = cleanPath(path);
    if (clean && isScreenshotPage(clean)) paths.add(clean);
  }
  return [...paths];
}

/** Throws unless the key is a screenshot's: under og/, with no empty, "." or ".." segment. */
export function assertScreenshotKey(key: string) {
  const parts = key.split("/");
  if (!key.startsWith(screenshotPrefix) || parts.length < 2 || parts.some((part) => !part || /^\.+$/.test(part))) {
    throw new Error(`Refusing to touch "${key}": screenshots live under ${screenshotPrefix} only.`);
  }
  return key;
}

/** A page's screenshot key: "/" → og/index.png, "/u/pu/bca" → og/u/pu/bca.png. */
export function screenshotKey(path: string) {
  const clean = cleanPath(path);
  if (!clean) throw new Error(`Not a page path: "${path}"`);
  return assertScreenshotKey(`${screenshotPrefix}${clean === "/" ? "index" : clean.slice(1)}.png`);
}

/** Counts a run's bytes against the budget: `take` says whether one more file still fits, and counts it if so. */
export function screenshotBudget(limit = screenshotBudgetBytes) {
  let used = 0;
  return {
    take(bytes: number) {
      if (used + bytes > limit) return false;
      used += bytes;
      return true;
    },
    get used() {
      return used;
    },
  };
}
