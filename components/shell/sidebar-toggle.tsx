"use client";

import { SidebarSimple } from "@phosphor-icons/react";

import { useShell } from "./shell-context";

/** Opens the library drawer on small screens; hidden on desktop, where the sidebar is always there. */
export function SidebarToggle({ label = "Open library" }: { label?: string }) {
  const { setDrawerOpen } = useShell();
  return (
    <button
      type="button"
      onClick={() => setDrawerOpen(true)}
      aria-label={label}
      className="inline-flex size-7 shrink-0 items-center justify-center text-ink-muted transition-colors hover:bg-sunken hover:text-ink lg:hidden"
    >
      <SidebarSimple size={16} />
    </button>
  );
}
