import { ArrowLeft } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";

import { SiteFooter } from "@/components/landing/site-footer";
import { SiteNav } from "@/components/landing/site-nav";
import { AppShell } from "@/components/shell/app-shell";
import { SiteSidebar } from "@/components/shell/sidebar";
import { SitePage } from "@/components/site/page";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <AppShell nav={<SiteNav />} sidebar={<SiteSidebar />} footer={<SiteFooter />}>
      <SitePage crumbs={[{ label: "Not found" }]} className="flex items-center justify-center">
        <div className="max-w-md py-16 text-center">
          <p className="font-mono text-xs text-ink-muted">404</p>
          <h1 className="mt-2 text-[1.75rem] font-medium tracking-[-0.025em]">Page not found</h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            The link may be old, or the paper was moved to another subject. Browse from the sidebar or search.
          </p>
          <ButtonLink href="/" variant="secondary" size="sm" className="mt-5">
            <ArrowLeft size={14} aria-hidden />
            Back to the front page
          </ButtonLink>
        </div>
      </SitePage>
    </AppShell>
  );
}
