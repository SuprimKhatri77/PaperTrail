"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, type ReactNode } from "react";

import { preloadPalette, useOpenPalette } from "@/components/site/command-palette";
import { cn } from "@/lib/utils";

/*
 * Buttons that show a key and answer to it, as on langfuse.com ("Start free S").
 * The key works anywhere on the page unless you are typing in a field.
 */

const look = {
  dark: "bg-ink text-paper hover:bg-ink/88 [&_kbd]:border-paper/25 [&_kbd]:text-paper/75",
  light:
    "border border-lp-line bg-lp-panel text-ink hover:border-ink/30 hover:bg-paper [&_kbd]:border-lp-line [&_kbd]:text-ink-muted",
};

const base =
  "group inline-flex h-9 items-center gap-2.5 px-3 text-[13px] font-medium whitespace-nowrap select-none " +
  "transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.97]";

function typing(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

function useKey(key: string, action: () => void) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented || typing(event.target)) return;
    if (event.key.toLowerCase() !== key.toLowerCase()) return;
    event.preventDefault();
    action();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);
}

function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex size-5 items-center justify-center border font-mono text-[10px] leading-none font-normal transition-colors">
      {children}
    </kbd>
  );
}

/** A link that also follows its key. */
export function KeyLink({
  href,
  shortcut,
  tone = "light",
  className,
  children,
}: {
  href: Route;
  shortcut: string;
  tone?: keyof typeof look;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  useKey(shortcut, () => router.push(href));
  return (
    <Link href={href} aria-keyshortcuts={shortcut.toUpperCase()} className={cn(base, look[tone], className)}>
      {children}
      <Key>{shortcut.toUpperCase()}</Key>
    </Link>
  );
}

/** Opens the ⌘K palette ("/" already opens it everywhere). Falls back to /search without JavaScript. */
export function SearchKeyButton({
  tone = "light",
  className,
  children,
}: {
  tone?: keyof typeof look;
  className?: string;
  children: ReactNode;
}) {
  const openPalette = useOpenPalette();
  return (
    <a
      href="/search"
      aria-keyshortcuts="/"
      onPointerEnter={preloadPalette}
      onFocus={preloadPalette}
      onClick={(event) => {
        if (!openPalette || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        openPalette();
      }}
      className={cn(base, look[tone], className)}
    >
      {children}
      <Key>/</Key>
    </a>
  );
}
