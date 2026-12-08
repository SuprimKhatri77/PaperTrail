import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminAccount, AdminAccountSkeleton } from "@/components/admin/admin-account";
import { AdminNav, AdminNavLinks } from "@/components/admin/admin-nav";
import { MobileNav } from "@/components/admin/mobile-nav";
import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin · PaperTrail" },
  robots: { index: false, follow: false },
};

export default function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-sidebar px-3 pb-2.5 lg:flex">
        <div className="flex h-12 items-center gap-2 px-1">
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
        <header className="sticky top-0 z-30 flex h-12 items-center gap-2 border-b border-line bg-paper/90 px-3 backdrop-blur-md lg:hidden">
          <MobileNav />
          <Logo />
          <div className="ml-auto">
            <Suspense fallback={<span className="skeleton block size-8 rounded-full" />}>
              <AdminAccount compact />
            </Suspense>
          </div>
        </header>
        <main className="flex-1 bg-paper">{children}</main>
      </div>
    </div>
  );
}
