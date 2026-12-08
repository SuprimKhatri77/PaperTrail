"use client";

import { SidebarSimple } from "@phosphor-icons/react";

import { useShell } from "./shell-context";

export function SidebarToggle() {
  const { toggleSidebar } = useShell();
  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-label="Toggle sidebar"
      aria-keyshortcuts="Control+B Meta+B"
      title="Toggle sidebar (⌘B)"
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-sunken hover:text-ink"
    >
      <SidebarSimple size={16} />
    </button>
  );
}
