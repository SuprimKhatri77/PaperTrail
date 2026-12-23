import type { Metadata } from "next";

import { SitePage } from "@/components/site/page";
import { ArrowLink } from "@/components/ui/arrow-link";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

/** A university, subject, paper or note that doesn't exist (any more); the (site) layout gives the shell. */
export default function SiteNotFound() {
  return (
    <SitePage crumbs={[{ label: "Not found" }]} className="flex items-center justify-center">
      <div className="max-w-md py-16 text-center">
        <p className="font-mono text-xs text-ink-muted">404</p>
        <h1 className="mt-2 text-[1.75rem] leading-tight font-medium tracking-[-0.025em] text-balance">
          Harayo! Not in the pile
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          It went missing: the link may be old, or the paper was moved to another subject. Browse from the sidebar or
          search.
        </p>
        <ArrowLink href="/" direction="left" className="mt-5">
          Back to the front page
        </ArrowLink>
      </div>
    </SitePage>
  );
}
