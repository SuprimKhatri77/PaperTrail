import type { Metadata } from "next";
import { Toaster } from "sonner";

import { AdminShortcuts } from "@/components/admin/admin-shortcuts";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { SidebarDrawer } from "@/components/shell/app-shell";
import { ShellProvider } from "@/components/shell/shell-context";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin · Hernehoraa" },
  robots: { index: false, follow: false },
};

/**
 * The admin app, in the public site's palette (`site-theme`): a sidebar with
 * the grouped nav and your account, and the page beside it. Each page draws
 * its own top bar and title (components/admin/page.tsx). Below lg the
 * sidebar is a drawer opened from the top bar.
 */
export default function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <ShellProvider>
      <AdminShortcuts />
      <div className="site-theme flex min-h-dvh bg-lp-bg text-ink">
        <aside
          aria-label="Admin sidebar"
          className="sticky top-0 hidden h-dvh w-60 shrink-0 border-r border-lp-line lg:block"
        >
          <AdminSidebar />
        </aside>
        <SidebarDrawer title="Admin menu" description="Content, catalog and account">
          <AdminSidebar />
        </SidebarDrawer>
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>
      {/* Only the admin shows toasts, so the public pages don't load sonner. */}
      <Toaster
        position="bottom-right"
        toastOptions={{
          classNames: {
            toast: "!bg-surface-raised !text-ink !border !border-line-strong !shadow-float !rounded-lg !font-sans",
            description: "!text-ink-soft",
          },
        }}
      />
    </ShellProvider>
  );
}
