"use client";

import { X } from "@phosphor-icons/react";
import { Dialog } from "radix-ui";
import type { MouseEvent, ReactNode } from "react";

import { PaletteProvider } from "@/components/site/command-palette";
import { NavShortcut } from "./nav-switch";
import { ShellProvider, useShell } from "./shell-context";

/**
 * Public layout, after langfuse.com: the site navigation on top, then three
 * columns that run to the bottom of the page.
 *
 *   ┌───────────────── nav ─────────────────┐
 *   │ sidebar │ page <main>      │ page rail │
 *   │         ├──────────────────┤           │
 *   │         │ footer           │           │
 *   └─────────┴──────────────────┴───────────┘
 *
 * Pages render straight into the grid (see components/site/page.tsx): their
 * <main> takes the middle cell and their optional rail the right column, so
 * the footer sits between the two rails. Below lg the sidebar is a drawer.
 * The sidebar shows only for visitors who picked the tree (data-nav, see
 * components/shell/nav-switch.tsx); everyone else gets the catalog bar in the
 * page's top bar (components/shell/catalog-bar.tsx), and the page takes the
 * sidebar's width. `site-theme` gives everything inside the landing's palette
 * (globals.css).
 */
export function AppShell({
  nav,
  sidebar,
  footer,
  children,
}: {
  nav: ReactNode;
  sidebar: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <PaletteProvider>
      <ShellProvider>
        <NavShortcut />
        <div className="site-theme flex min-h-dvh flex-col bg-lp-bg text-ink">
          {nav}
          <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-rows-[1fr_auto] lg:grid-cols-[auto_minmax(0,1fr)_auto]">
            <aside aria-label="Library" className="hidden w-60 border-r border-lp-line lg:row-span-2 nav-tree:lg:block">
              <div className="sticky top-14 flex h-[calc(100dvh-3.5rem)] flex-col">{sidebar}</div>
            </aside>
            <SidebarDrawer>{sidebar}</SidebarDrawer>
            {children}
            <div className="min-w-0 lg:col-start-2 lg:row-start-2">{footer}</div>
          </div>
        </div>
      </ShellProvider>
    </PaletteProvider>
  );
}

/** The sidebar as a drawer below lg, opened by <SidebarToggle>; links inside close it. */
export function SidebarDrawer({
  title = "Library",
  description = "Browse universities, programs and classes",
  children,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
}) {
  const { drawerOpen, setDrawerOpen } = useShell();

  // Close after following a link inside the drawer, or picking the bar over the tree.
  function onClick(event: MouseEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("a[href], [data-drawer-close]")) setDrawerOpen(false);
  }

  return (
    <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30 data-[state=closed]:animate-scrim-out data-[state=open]:animate-scrim-in lg:hidden" />
        <Dialog.Content
          onClick={onClick}
          className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-lp-line bg-lp-bg shadow-float outline-none data-[state=closed]:animate-drawer-out-left data-[state=open]:animate-drawer-in-left lg:hidden"
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          <Dialog.Description className="sr-only">{description}</Dialog.Description>
          <Dialog.Close
            aria-label="Close navigation"
            className="absolute top-2 right-2 z-10 inline-flex size-8 items-center justify-center text-ink-muted hover:bg-sunken hover:text-ink"
          >
            <X size={16} />
          </Dialog.Close>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
