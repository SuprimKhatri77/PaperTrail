import type { Metadata } from "next";

import { SitePage } from "@/components/site/page";
import { ArrowLink } from "@/components/ui/arrow-link";

export const metadata: Metadata = {
  title: "Page not found",
  // No robots here: Next adds noindex to every not-found page itself, and a second one only repeats it.
};

/** A university, subject, paper or note that doesn't exist (any more); the (site) layout gives the shell. */
export default function SiteNotFound() {
  return (
    // At least a screen tall: it replaces a page's loading skeleton, and a shorter note would pull the footer up
    // into view (a layout shift of 0.2-0.5 on a slow phone).
    <SitePage
      crumbs={[{ label: "Not found" }]}
      className="flex min-h-[100svh] items-center justify-start px-4 pt-[12vh]"
    >
      <div className="max-w-md py-16 text-center">
        <p className="font-mono text-xs text-ink-muted">404</p>
        <h1 className="mt-2 text-[1.75rem] leading-tight font-medium tracking-[-0.025em] text-balance">
          Harayo! Not in the pile
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          The link may be old, or the paper was moved to another subject. Browse from the sidebar or search.
        </p>
        <ArrowLink href="/" direction="left" className="mt-5">
          Back home
        </ArrowLink>
      </div>
    </SitePage>
  );
}
