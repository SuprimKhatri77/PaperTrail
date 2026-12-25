"use client";

import { SidebarSimple } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { useShell } from "./shell-context";

/** Opens the library drawer on small screens; hidden on desktop, where the sidebar is always there. */
export function SidebarToggle({ label = "Open library", className }: { label?: string; className?: string }) {
  const { setDrawerOpen } = useShell();
  return (
    <button
      type="button"
      onClick={() => setDrawerOpen(true)}
      aria-label={label}
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center text-ink-muted transition-colors hover:bg-sunken hover:text-ink lg:hidden",
        className,
      )}
    >
      <SidebarSimple size={16} />
    </button>
  );
}
