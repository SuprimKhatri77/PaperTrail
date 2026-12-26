"use client";

import { Browser, SidebarSimple } from "@phosphor-icons/react";
import { useEffect } from "react";

import { readPreference, writePreference } from "@/lib/preferences";
import { usePreference } from "@/lib/use-preference";
import { cn } from "@/lib/utils";

const options = [
  {
    value: "bar",
    label: "Show navigation as a bar",
    Icon: Browser,
    // The first paint follows <html>'s data-nav (React doesn't know the choice until it hydrates).
    shown: "nav-bar:bg-sunken nav-bar:text-ink",
  },
  {
    value: "tree",
    label: "Show navigation as a tree",
    Icon: SidebarSimple,
    shown: "nav-tree:bg-sunken nav-tree:text-ink",
  },
] as const;

/**
 * Bar or tree: how the catalog's navigation shows, remembered on this device. At the end of the bar and at the top
 * of the sidebar. Picking the bar from the phone drawer closes it (`data-drawer-close`, components/shell/app-shell.tsx).
 */
export function NavSwitch({ className }: { className?: string }) {
  const nav = usePreference("nav");
  return (
    <div
      role="group"
      aria-label="Navigation layout"
      className={cn("inline-flex shrink-0 items-center border border-lp-line bg-lp-bg", className)}
    >
      {options.map(({ value, label, Icon, shown }) => (
        <button
          key={value}
          type="button"
          aria-label={label}
          aria-pressed={nav === null ? undefined : nav === value}
          aria-keyshortcuts={NAV_KEY}
          title={`${label} (${NAV_KEY} switches)`}
          data-drawer-close={value === "bar" ? "" : undefined}
          onClick={() => writePreference("nav", value)}
          className={cn(
            "inline-flex size-6 items-center justify-center text-ink-muted transition-colors duration-150 hover:text-ink",
            "not-first:border-l not-first:border-lp-line focus-visible:-outline-offset-2",
            shown,
          )}
        >
          <Icon size={14} aria-hidden />
        </button>
      ))}
    </div>
  );
}

/** The key that flips bar ⇄ tree, as in other apps' sidebar toggle. */
export const NAV_KEY = "[";

/**
 * Listens for NAV_KEY anywhere on the page (not while typing in a field, nor with a modifier held) and flips the
 * navigation between the bar and the sidebar tree. Mounted once, by the shell.
 */
export function NavShortcut() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== NAV_KEY || event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      ) {
        return;
      }
      event.preventDefault();
      writePreference("nav", readPreference("nav") === "tree" ? "bar" : "tree");
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
  return null;
}
