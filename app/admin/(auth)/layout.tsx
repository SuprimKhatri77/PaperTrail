import type { Metadata } from "next";

import { SiteFooter } from "@/components/landing/site-footer";
import { SiteNav } from "@/components/landing/site-nav";
import { AppShell } from "@/components/shell/app-shell";
import { SiteSidebar } from "@/components/shell/sidebar";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** Sign-in, sign-up and password pages share the public shell (nav, rails, footer). */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell nav={<SiteNav />} sidebar={<SiteSidebar />} footer={<SiteFooter />}>
      {children}
    </AppShell>
  );
}
