import { AppShell } from "@/components/shell/app-shell";
import { SiteSidebar } from "@/components/shell/sidebar";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell sidebar={<SiteSidebar />}>
      <main className="flex flex-1 flex-col">{children}</main>
    </AppShell>
  );
}
