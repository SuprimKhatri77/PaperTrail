"use client";

import { ArrowsIn, ArrowsOut } from "@phosphor-icons/react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

/*
 * Full-screen viewing for a paper or note. The viewer is wrapped in a
 * FullscreenTarget; a FullscreenButton elsewhere on the page (the page's
 * actions, the peek panel's header) asks it to go full screen by id.
 *
 * It uses the browser's Fullscreen API. Where that is missing (iPhone
 * Safari only allows it for video) the viewer covers the window instead.
 * Either way a bar on top shows the title and a way out (Esc also works).
 */

const REQUEST = "papertrail:fullscreen";

type Mode = "off" | "native" | "overlay";

export function FullscreenTarget({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("off");

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    async function enter() {
      if (document.fullscreenElement) return;
      // fullscreenEnabled is false (or missing) where the API isn't available.
      if (document.fullscreenEnabled && typeof element!.requestFullscreen === "function") {
        try {
          await element!.requestFullscreen();
          return;
        } catch {
          // Refused (no user gesture, or not allowed here): cover the window instead.
        }
      }
      setMode("overlay");
    }
    function onChange() {
      setMode((current) =>
        document.fullscreenElement === element ? "native" : current === "native" ? "off" : current,
      );
    }
    element.addEventListener(REQUEST, enter);
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      element.removeEventListener(REQUEST, enter);
      document.removeEventListener("fullscreenchange", onChange);
    };
  }, []);

  // The overlay fallback: Esc closes it and the page behind doesn't scroll.
  useEffect(() => {
    if (mode !== "overlay") return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setMode("off");
    }
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      root.style.overflow = overflow;
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [mode]);

  function exit() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else setMode("off");
  }

  const on = mode !== "off";
  return (
    <div
      ref={ref}
      id={id}
      data-fullscreen={on || undefined}
      // h-full when off, so a viewer that fills its parent (the peek panel) still can.
      className={cn("group/fs h-full", on && "fixed inset-0 z-[60] flex flex-col bg-lp-bg text-ink")}
    >
      {on ? (
        <div className="flex h-11 shrink-0 items-center gap-3 border-b border-line bg-paper pr-2 pl-4">
          <p className="min-w-0 flex-1 truncate text-[13px] font-medium">{title}</p>
          <Button variant="ghost" size="sm" onClick={exit} autoFocus>
            <ArrowsIn size={16} aria-hidden />
            Exit full screen
            <Kbd className="ml-1 max-sm:hidden">Esc</Kbd>
          </Button>
        </div>
      ) : null}
      <div className={on ? "min-h-0 flex-1 overflow-y-auto" : "h-full"}>{children}</div>
    </div>
  );
}

/**
 * Opens the viewer with this id full screen. With `shortcut`, F does too
 * (for pages with a single viewer).
 */
export function FullscreenButton({
  target,
  shortcut = false,
  variant = "secondary",
  compact = false,
  className,
}: {
  target: string;
  shortcut?: boolean;
  variant?: "secondary" | "ghost";
  /** On a phone, a square icon button (the label stays for screen readers). */
  compact?: boolean;
  className?: string;
}) {
  useEffect(() => {
    if (!shortcut) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "f" || event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      const typing =
        event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable]");
      if (typing || document.fullscreenElement) return;
      event.preventDefault();
      document.getElementById(target)?.dispatchEvent(new Event(REQUEST));
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [shortcut, target]);

  return (
    <Button
      variant={variant}
      size="sm"
      title={shortcut ? "Full screen (F)" : "Full screen"}
      aria-keyshortcuts={shortcut ? "F" : undefined}
      onClick={() => document.getElementById(target)?.dispatchEvent(new Event(REQUEST))}
      className={cn(compact && "max-sm:w-7 max-sm:px-0", className)}
    >
      <ArrowsOut size={16} aria-hidden />
      <span className={compact ? "max-sm:sr-only" : undefined}>Full screen</span>
    </Button>
  );
}
