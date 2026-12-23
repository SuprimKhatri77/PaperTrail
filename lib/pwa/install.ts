/**
 * Which "install the app" hint a browser gets, from its user agent:
 * - "ios": iPhone or iPad. No install prompt exists there, only Share → Add to
 *   Home Screen (Safari, and since iOS 16.4 other browsers too). iPadOS asks
 *   for the desktop site, so it is told apart from a Mac by its touch screen.
 * - "android": an Android phone; the hint waits for the browser's own
 *   beforeinstallprompt, which only Chromium browsers send.
 * - null: anything else (desktops, and in-app browsers such as Facebook's or
 *   Instagram's, which can't add to the home screen).
 */
export type InstallPlatform = "ios" | "android";

export function installPlatform(userAgent: string, maxTouchPoints = 0): InstallPlatform | null {
  if (/FBAN|FBAV|FB_IAB|Instagram|Line\/|; wv\)/.test(userAgent)) return null;
  if (/iPhone|iPod/.test(userAgent)) return "ios";
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return "ios";
  // Android tablets drop "Mobile" from the agent; the hint is for phones.
  if (/Android/.test(userAgent) && /Mobile/.test(userAgent)) return "android";
  return null;
}

/** Remembers that the hint was dismissed, for good. */
export const INSTALL_HINT_DISMISSED_KEY = "hh:install-hint-dismissed";
