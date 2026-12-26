import type { captureRouterTransitionStart } from "@sentry/nextjs";

// First thing on every page: takes the browser functions the print pass checks with, before anything else can swap them.
import "@/lib/print-pass/client";
import { sentryOptions } from "@/lib/sentry-options";

// Sentry is loaded after the page, and only with a DSN: it would otherwise add
// about 64 KB gzip to every route. Errors in the first moments before it
// loads are not reported.
let onTransition: typeof captureRouterTransitionStart | undefined;

if (sentryOptions.enabled) {
  void import("@sentry/nextjs").then((Sentry) => {
    Sentry.init(sentryOptions);
    onTransition = Sentry.captureRouterTransitionStart;
  });
}

export function onRouterTransitionStart(...args: Parameters<typeof captureRouterTransitionStart>) {
  onTransition?.(...args);
}
