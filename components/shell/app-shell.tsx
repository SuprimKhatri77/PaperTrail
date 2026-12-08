"use client";

import { X } from "@phosphor-icons/react";
import { Dialog } from "radix-ui";
import type { MouseEvent, ReactNode } from "react";

import { PaletteProvider } from "@/components/site/command-palette";
import { ShellProvider, useShell } from "./shell-context";

/**
 * App layout: a sidebar on the left (a drawer below lg) and the page on the
 * right. Pages render their own top bar (see components/site/page.tsx), so
 * breadcrumbs come from the page's data.
 */
export function AppShell({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  return (
    <PaletteProvider>
      <ShellProvider>
        <div className="flex min-h-dvh">
          <aside
            aria-label="Sidebar"
            className="app-sidebar sticky top-0 hidden h-dvh w-60 shrink-0 overflow-hidden border-r border-line bg-sidebar lg:block"
          >
            {/* Fixed width inside, so the content slides out instead of reflowing while the width animates. */}
            <div className="app-sidebar-inner flex h-full w-60 flex-col">{sidebar}</div>
          </aside>
          <SidebarDrawer>{sidebar}</SidebarDrawer>
          <div className="flex min-w-0 flex-1 flex-col">{children}</div>
        </div>
      </ShellProvider>
    </PaletteProvider>
  );
}

function SidebarDrawer({ children }: { children: ReactNode }) {
  const { drawerOpen, setDrawerOpen } = useShell();

  // Close after following a link inside the drawer.
  function onClick(event: MouseEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("a[href]")) setDrawerOpen(false);
  }

  return (
    <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 animate-fade bg-black/30 lg:hidden" />
        <Dialog.Content
          onClick={onClick}
          className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-line bg-sidebar shadow-float outline-none data-[state=open]:animate-[slide-in_200ms_var(--ease-out)] lg:hidden"
        >
          <Dialog.Title className="sr-only">Navigation</Dialog.Title>
          <Dialog.Description className="sr-only">Browse universities, programs and classes</Dialog.Description>
          <Dialog.Close
            aria-label="Close navigation"
            className="absolute top-2.5 right-2.5 inline-flex size-8 items-center justify-center rounded-md text-ink-muted hover:bg-sunken hover:text-ink"
          >
            <X size={16} />
          </Dialog.Close>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
