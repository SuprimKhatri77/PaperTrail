import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminAccount, AdminAccountSkeleton } from "@/components/admin/admin-account";
import { AdminNav, AdminNavLinks } from "@/components/admin/admin-nav";
import { AdminCrumbs, AdminCrumbsProvider, AdminCrumbsView } from "@/components/admin/admin-top-bar";
import { MobileNav } from "@/components/admin/mobile-nav";
import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin · PaperTrail" },
  robots: { index: false, follow: false },
};

export default function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminCrumbsProvider>
      <div className="flex min-h-full flex-1">
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-sidebar px-3 pb-2.5 lg:flex">
          <div className="-mx-3 flex h-11 shrink-0 items-center gap-2 border-b border-line px-4">
            <Logo />
            <span className="rounded-xs border border-line px-1.5 py-0.5 font-mono text-[11px] text-ink-muted">
              admin
            </span>
          </div>
          <div className="mt-2 flex-1 overflow-y-auto">
            <Suspense fallback={<AdminNavLinks pathname={null} />}>
              <AdminNav />
            </Suspense>
          </div>
          <div className="border-t border-line pt-2">
            <Suspense fallback={<AdminAccountSkeleton />}>
              <AdminAccount />
            </Suspense>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-11 shrink-0 items-center gap-2 border-b border-line bg-paper px-3 lg:px-4">
            <div className="lg:hidden">
              <MobileNav />
            </div>
            <Suspense fallback={<AdminCrumbsView pathname={null} />}>
              <AdminCrumbs />
            </Suspense>
            <div className="ml-auto lg:hidden">
              <Suspense fallback={<span className="skeleton block size-8 rounded-full" />}>
                <AdminAccount compact />
              </Suspense>
            </div>
          </header>
          <main className="flex-1 bg-paper">{children}</main>
        </div>
      </div>
    </AdminCrumbsProvider>
  );
}
