"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { SIDEBAR_STORAGE_KEY } from "@/lib/shell";

type Shell = {
  /** Collapses the sidebar on desktop, opens the drawer below lg. */
  toggleSidebar: () => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
};

const ShellContext = createContext<Shell | null>(null);

const desktop = () => window.matchMedia("(min-width: 1024px)").matches;

function toggleDesktopSidebar() {
  const root = document.documentElement;
  const collapsed = root.dataset.sidebar !== "collapsed";
  if (collapsed) root.dataset.sidebar = "collapsed";
  else delete root.dataset.sidebar;
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "collapsed" : "open");
  } catch {
    // Storage blocked: the choice still applies for this page view.
  }
}

export function ShellProvider({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const toggleSidebar = useCallback(() => {
    if (desktop()) toggleDesktopSidebar();
    else setDrawerOpen((open) => !open);
  }, []);

  // Cmd/Ctrl+B toggles the sidebar, as in most app UIs.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "b") {
        event.preventDefault();
        toggleSidebar();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [toggleSidebar]);

  return (
    <ShellContext.Provider value={{ toggleSidebar, drawerOpen, setDrawerOpen }}>
      {children}
    </ShellContext.Provider>
  );
}

export function useShell() {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error("useShell must be used inside ShellProvider");
  return shell;
}
