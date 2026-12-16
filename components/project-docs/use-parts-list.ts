"use client";

import { useSyncExternalStore } from "react";

/*
 * Whether the writer's parts list (the left column) is open. Remembered in
 * this browser; with storage blocked it still toggles for this page view.
 */

const STORAGE_KEY = "pd-parts-list";
const listeners = new Set<() => void>();
let memory: boolean | null = null;

function read(): boolean {
  if (memory !== null) return memory;
  try {
    return localStorage.getItem(STORAGE_KEY) !== "closed";
  } catch {
    return true;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function write(open: boolean) {
  memory = open;
  try {
    localStorage.setItem(STORAGE_KEY, open ? "open" : "closed");
  } catch {
    // Storage blocked: `memory` keeps it for this page view.
  }
  listeners.forEach((listener) => listener());
}

/** [open, setOpen]: open on the server and on a first visit. */
export function usePartsList() {
  const open = useSyncExternalStore(subscribe, read, () => true);
  return [open, write] as const;
}
