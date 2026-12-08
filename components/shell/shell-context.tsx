"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

/** The library drawer on small screens (on desktop the sidebar is always shown). */
type Shell = {
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
};

const ShellContext = createContext<Shell | null>(null);

export function ShellProvider({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  return <ShellContext.Provider value={{ drawerOpen, setDrawerOpen }}>{children}</ShellContext.Provider>;
}

export function useShell() {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error("useShell must be used inside ShellProvider");
  return shell;
}
