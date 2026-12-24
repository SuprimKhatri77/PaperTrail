"use client";

import { Desktop, Moon, Sun } from "@phosphor-icons/react";
import { useEffect, useSyncExternalStore } from "react";

import {
  applyTheme,
  isThemePreference,
  resolveTheme,
  THEME_STORAGE_KEY,
  themeColors,
  type ThemePreference,
} from "@/lib/theme";
import { cn } from "@/lib/utils";

const options = [
  { value: "system", label: "System", Icon: Desktop },
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
] as const;

const listeners = new Set<() => void>();
const media = () => window.matchMedia("(prefers-color-scheme: dark)");

function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function apply(preference: ThemePreference) {
  applyTheme(resolveTheme(preference, media().matches));
}

function setPreference(preference: ThemePreference) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Storage blocked: the choice still applies for this page view.
  }
  apply(preference);
  listeners.forEach((listener) => listener());
}

/** The theme showing, which changes with the preference and, under "system", with the OS. */
function subscribeTheme(listener: () => void) {
  const query = media();
  listeners.add(listener);
  query.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    query.removeEventListener("change", listener);
  };
}

/**
 * The mobile browser bar's colour for the theme showing. React hoists the tag
 * into <head> and keeps it from page to page; the theme script's own tag
 * covers the first paint, before this renders.
 */
export function ThemeBar() {
  const theme = useSyncExternalStore(
    subscribeTheme,
    () => resolveTheme(readPreference(), media().matches),
    () => null,
  );
  return theme ? <meta name="theme-color" content={themeColors[theme]} /> : null;
}

/** Whether a key press lands in a field being typed in (a text box, a menu, a contenteditable). */
export function typing(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/**
 * D flips between light and dark on every page, unless you're typing in a
 * field. From "system" it flips whatever is showing now, and the flip sticks.
 */
export function ThemeShortcut() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.repeat ||
        event.defaultPrevented ||
        typing(event.target)
      )
        return;
      if (event.key !== "d" && event.key !== "D") return;
      event.preventDefault();
      setPreference(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
  return null;
}

export function ThemeSwitcher({ className }: { className?: string }) {
  const preference = useSyncExternalStore(subscribe, readPreference, () => null);

  // Follow OS changes while the preference is "system".
  useEffect(() => {
    if (preference !== "system") return;
    const query = media();
    const onChange = () => apply("system");
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [preference]);

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className={cn("inline-flex items-center gap-0.5 rounded-md border border-line bg-surface p-0.5", className)}
    >
      {options.map(({ value, label, Icon }) => {
        const active = preference === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => setPreference(value)}
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-sm transition-colors duration-150",
              active ? "bg-sunken text-ink" : "text-ink-muted hover:text-ink",
            )}
          >
            <Icon size={15} weight={active ? "bold" : "regular"} />
          </button>
        );
      })}
    </div>
  );
}
