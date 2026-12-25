"use client";

import { Desktop, Moon, Sun } from "@phosphor-icons/react";
import { useEffect, useSyncExternalStore } from "react";

import { readPreference, subscribePreferences, writePreference } from "@/lib/preferences";
import { applyTheme, resolveTheme, themeColors, type ThemePreference } from "@/lib/theme";
import { usePreference } from "@/lib/use-preference";
import { cn } from "@/lib/utils";

const options = [
  { value: "system", label: "System", Icon: Desktop },
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
] as const;

const media = () => window.matchMedia("(prefers-color-scheme: dark)");

function apply(preference: ThemePreference) {
  applyTheme(resolveTheme(preference, media().matches));
}

/** Saves the theme (lib/preferences.ts) and shows it. */
function setPreference(preference: ThemePreference) {
  apply(preference);
  writePreference("theme", preference);
}

/** The theme showing, which changes with the preference and, under "system", with the OS. */
function subscribeTheme(listener: () => void) {
  const query = media();
  const unsubscribe = subscribePreferences(listener);
  query.addEventListener("change", listener);
  return () => {
    unsubscribe();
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
    () => resolveTheme(readPreference("theme"), media().matches),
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
  const preference = usePreference("theme");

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
