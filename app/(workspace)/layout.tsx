import { Toaster } from "sonner";

/**
 * Full-screen tools (the proposal and report writer): no site navigation,
 * sidebar or footer, so the tool gets the whole window. Pages bring their own
 * slim top bar with a link home. `site-theme` keeps the public pages' palette.
 * The writer already uses sonner (undo after removing a block, export errors),
 * so its toasts get a place here, styled like the admin's.
 */
export default function WorkspaceLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="site-theme flex h-dvh flex-col overflow-hidden bg-paper text-ink">
      {children}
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
