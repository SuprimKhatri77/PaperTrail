"use client";

import { MagnifyingGlass } from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

// The dialog (cmdk, the search query) loads on first open, or earlier when
// the pointer or focus reaches a search button.
const loadPalette = () => import("./palette-dialog");
const Palette = dynamic(() => loadPalette().then((module) => module.Palette), { ssr: false });

/** Starts loading the dialog, for search buttons on hover or focus. */
export function preloadPalette() {
  void loadPalette();
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

const PaletteContext = createContext<(() => void) | null>(null);

/**
 * Mounts the command palette once for the app and registers the global
 * shortcuts (Cmd/Ctrl+K and "/"). Search buttons inside open it.
 */
export function PaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openPalette = useCallback(() => setOpen(true), []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
        return;
      }
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.defaultPrevented &&
        !isTypingTarget(event.target)
      ) {
        event.preventDefault();
        setOpen(true);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <PaletteContext.Provider value={openPalette}>
      {children}
      {open ? <Palette open={open} onOpenChange={setOpen} /> : null}
    </PaletteContext.Provider>
  );
}

/** Opens the palette from anywhere inside a PaletteProvider (null outside one). */
export function useOpenPalette() {
  return useContext(PaletteContext);
}

/**
 * Opens the palette. A real link to /search, so it works without JavaScript
 * (or outside a PaletteProvider).
 */
export function SearchButton({ className }: { className?: string }) {
  const openPalette = useContext(PaletteContext);
  return (
    <a
      href="/search"
      aria-label="Search papers and notes"
      aria-keyshortcuts="Control+K Meta+K"
      onPointerEnter={preloadPalette}
      onFocus={preloadPalette}
      onClick={(event) => {
        if (!openPalette) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        openPalette();
      }}
      className={cn(
        "flex h-8 items-center gap-2 rounded-md border border-line bg-surface-raised px-2 text-[13px] text-ink-muted shadow-sm transition-colors hover:bg-sunken hover:text-ink",
        className,
      )}
    >
      <MagnifyingGlass size={14} aria-hidden />
      <span>Search</span>
      <Kbd className="ml-auto">⌘K</Kbd>
    </a>
  );
}
