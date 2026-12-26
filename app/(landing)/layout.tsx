import { InstallHint } from "@/components/pwa/install-hint";
import { PaletteProvider } from "@/components/site/command-palette";
import { SendPaperButton } from "@/components/site/send-paper";
import { WhatsappButton } from "@/components/site/whatsapp-button";

/** The marketing front page: its own top navigation and footer, no app sidebar. */
export default function LandingLayout({ children }: LayoutProps<"/">) {
  return (
    <PaletteProvider>
      <div className="lp-root flex min-h-dvh flex-col bg-lp-bg text-ink">
        {children}
        <InstallHint />
        <SendPaperButton />
        <WhatsappButton />
      </div>
    </PaletteProvider>
  );
}
