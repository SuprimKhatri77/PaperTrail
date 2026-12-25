import "server-only";

import { cacheLife } from "next/cache";

import { shareImageCacheControl } from "@/components/site/share-image";
import { env } from "@/lib/env";
import { screenshotKey } from "@/lib/seo/og-screenshots";
import { publicFileUrl } from "@/lib/storage/r2";

/*
 * A page's share image is its screenshot when there is one: scripts/og-screenshots.ts stores one per main and
 * catalog page in R2 after each production deploy (og/<page path>.png). Until it has run for a page, and wherever
 * FILES_URL isn't set (local, CI), the page's drawn card is served instead.
 */

/** How long the image route waits for the stored screenshot before it draws the card instead. */
const fetchTimeoutMs = 3_000;

// Browsers, chat apps and Vercel's CDN keep either image for an hour, so a drawn card served before the screenshot
// was taken is replaced soon after.
const cacheControl = shareImageCacheControl;

/**
 * The stored screenshot's bytes, kept for an hour (the routes that don't read params are prerendered, and refresh
 * on the same clock). Null when there's none yet, or R2 didn't answer in time; that's kept only for a minute.
 */
async function storedScreenshot(path: string): Promise<Uint8Array | null> {
  "use cache";
  try {
    const response = await fetch(publicFileUrl(screenshotKey(path)), { signal: AbortSignal.timeout(fetchTimeoutMs) });
    const type = response.headers.get("content-type") ?? "";
    if (response.ok && type.startsWith("image/png")) {
      cacheLife("hours");
      return new Uint8Array(await response.arrayBuffer());
    }
  } catch {
    // Timed out or unreachable: the drawn card, for now.
  }
  cacheLife("minutes");
  return null;
}

/** The page's screenshot as its share image, or `drawn()` (its card) when there's none. */
export async function screenshotOr(path: string, drawn: () => Response | Promise<Response>): Promise<Response> {
  const screenshot = env.FILES_URL ? await storedScreenshot(path) : null;
  if (screenshot) {
    return new Response(screenshot as BodyInit, {
      headers: { "content-type": "image/png", "cache-control": cacheControl },
    });
  }
  const card = await drawn();
  const headers = new Headers(card.headers);
  headers.set("cache-control", cacheControl);
  return new Response(card.body, { status: card.status, headers });
}
