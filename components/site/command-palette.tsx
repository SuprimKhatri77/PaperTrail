"use client";

import { MagnifyingGlass } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { adminQueryKey, fetchIsAdmin } from "@/components/site/admin-access";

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

/** How long after G the A of "G then A" (go to the admin) still counts. */
const SEQUENCE_MS = 1000;

/**
 * Mounts the command palette once for the app and registers the global
 * shortcuts: Cmd/Ctrl+K and "/" open it, and G then A goes to the admin
 * (only when signed in as an admin; for anyone else it does nothing).
 * Search buttons inside open it.
 */
export function PaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openPalette = useCallback(() => setOpen(true), []);
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    let pressedG = 0;
    function onKeyDown(event: KeyboardEvent) {
      const plain =
        !event.metaKey && !event.ctrlKey && !event.altKey && !event.defaultPrevented && !isTypingTarget(event.target);
      if (plain && event.key.toLowerCase() === "g" && !event.shiftKey) {
        pressedG = event.timeStamp;
        return;
      }
      if (
        plain &&
        event.key.toLowerCase() === "a" &&
        !event.shiftKey &&
        pressedG &&
        event.timeStamp - pressedG < SEQUENCE_MS
      ) {
        pressedG = 0;
        event.preventDefault();
        // Asked only now, so visitors who never press it make no request.
        void queryClient
          .fetchQuery({ queryKey: adminQueryKey, queryFn: fetchIsAdmin, staleTime: 60_000 })
          .then((admin) => admin && router.push("/admin"));
        return;
      }
      pressedG = 0;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
        return;
      }
      if (event.key === "/" && plain) {
        event.preventDefault();
        setOpen(true);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [queryClient, router]);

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
