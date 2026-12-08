import { ArrowUpRight } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Suspense } from "react";

import { AdminAccount, AdminAccountSkeleton } from "@/components/admin/admin-account";
import { AdminNav, AdminNavLinks } from "@/components/admin/admin-nav";
import { Logo } from "@/components/logo";

/** Logo, grouped nav and your account: the desktop rail and the mobile drawer share it. */
export function AdminSidebar() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-lp-line px-4 pr-12 lg:pr-4">
        <Logo />
        <span className="font-mono text-[11px] text-ink-muted">/ admin</span>
      </div>
      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 pt-4 pb-6">
        <Suspense fallback={<AdminNavLinks pathname={null} />}>
          <AdminNav />
        </Suspense>
      </div>
      <div className="grid gap-1 border-t border-lp-line px-3 py-2">
        <Link
          href="/"
          target="_blank"
          className="group flex h-8 items-center gap-2 px-2 text-[13px] text-ink-soft transition-colors hover:text-ink"
        >
          <ArrowUpRight
            size={16}
            className="shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden
          />
          View the site
        </Link>
        <Suspense fallback={<AdminAccountSkeleton />}>
          <AdminAccount />
        </Suspense>
      </div>
    </div>
  );
}
