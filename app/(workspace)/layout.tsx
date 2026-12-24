import { Toaster } from "sonner";

import { SiteFooter } from "@/components/landing/site-footer";
import { SiteNav } from "@/components/landing/site-nav";
import { ToolFrameProvider } from "@/components/project-docs/tool-frame";

/**
 * Full-screen tools (the proposal and report writer, the slides): while you
 * edit there is no site navigation, sidebar or footer, so the tool gets the
 * whole window, with its own slim top bar and a link home. The start steps
 * show the site's top bar and footer (<ToolFrame>, tool-frame.tsx). `site-theme` keeps the public pages' palette.
 * The writer already uses sonner (undo after removing a block, export errors),
 * so its toasts get a place here, styled like the admin's.
 */
export default function WorkspaceLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="site-theme flex h-dvh flex-col overflow-hidden bg-paper text-ink">
      <ToolFrameProvider nav={<SiteNav />} footer={<SiteFooter />}>
        {children}
      </ToolFrameProvider>
      <Toaster
        position="bottom-right"
        toastOptions={{
          classNames: {
            toast: "!bg-surface-raised !text-ink !border !border-line-strong !shadow-float !rounded-lg !font-sans",
            description: "!text-ink-soft",
          },
        }}
      />
    </div>
  );
}
