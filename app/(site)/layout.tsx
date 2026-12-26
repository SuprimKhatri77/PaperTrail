import { SiteFooter } from "@/components/landing/site-footer";
import { SiteNav } from "@/components/landing/site-nav";
import { InstallHint } from "@/components/pwa/install-hint";
import { AppShell } from "@/components/shell/app-shell";
import { SiteSidebar } from "@/components/shell/sidebar";
import { SendPaperButton } from "@/components/site/send-paper";
import { WhatsappButton } from "@/components/site/whatsapp-button";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell nav={<SiteNav />} sidebar={<SiteSidebar />} footer={<SiteFooter />}>
      {children}
      <InstallHint />
      <SendPaperButton />
      <WhatsappButton />
    </AppShell>
  );
}
