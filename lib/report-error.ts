/**
 * Sends an error caught by an error boundary to Sentry. Sentry is loaded only
 * when a DSN is set (it is about 64 KB gzip), so without one this does nothing
 * and the SDK never reaches the browser.
 */
export function reportError(error: unknown) {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
  void import("@sentry/nextjs").then((Sentry) => Sentry.captureException(error));
}
