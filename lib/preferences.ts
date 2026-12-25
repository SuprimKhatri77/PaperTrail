import { THEME_STORAGE_KEY, themes, themeScript } from "./theme";

/*
 * A visitor's display preferences, kept in localStorage. Never a cookie: the
 * server doesn't read them, so pages stay static and cached. Each is on
 * <html> before the first paint (preferencesScript), so a page never flashes
 * the default first, and CSS follows it (globals.css: the dark and nav-*
 * variants).
 *
 * A new one is a line in `definitions`: with `attribute`, its value goes on
 * <html> as data-<attribute> (the fallback when nothing valid is stored), and
 * usePreference (lib/use-preference.ts) and writePreference read and change
 * it. The theme is the one with its own first-paint code (lib/theme.ts):
 * "system" resolves to the OS setting, and the browser bar takes its colour.
 */
const definitions = {
  theme: { key: THEME_STORAGE_KEY, values: themes, fallback: "system" },
  /** The catalog's navigation: a bar over the page (everyone's default) or the sidebar tree. */
  nav: { key: "nav", values: ["bar", "tree"], fallback: "bar", attribute: "nav" },
} as const satisfies Record<string, { key: string; values: readonly string[]; fallback: string; attribute?: string }>;

export type PreferenceName = keyof typeof definitions;
export type Preference<N extends PreferenceName> = (typeof definitions)[N]["values"][number];

const attributePreferences = Object.values(definitions).flatMap((definition) =>
  "attribute" in definition ? [[definition.key, definition.attribute, definition.values, definition.fallback]] : [],
);

/** Runs before first paint (app/layout.tsx): the theme, then each data-* preference from storage. */
export const preferencesScript = `${themeScript};(function(){var h=document.documentElement;${JSON.stringify(attributePreferences)}.forEach(function(p){var v=null;try{v=localStorage.getItem(p[0])}catch(e){}h.dataset[p[1]]=p[2].indexOf(v)>=0?v:p[3]})})()`;

export function isPreference<N extends PreferenceName>(name: N, value: unknown): value is Preference<N> {
  return typeof value === "string" && (definitions[name].values as readonly string[]).includes(value);
}

/** The preference in force. One kept on <html> is read from there, which is right even when storage is blocked. */
export function readPreference<N extends PreferenceName>(name: N): Preference<N> {
  const definition = definitions[name];
  let value: string | null | undefined;
  if ("attribute" in definition) {
    value = document.documentElement.dataset[definition.attribute];
  } else {
    try {
      value = localStorage.getItem(definition.key);
    } catch {
      // Storage blocked: the fallback.
    }
  }
  return isPreference(name, value) ? value : definition.fallback;
}

const listeners = new Set<() => void>();

export function subscribePreferences(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Saves a preference, puts it on <html> if it lives there, and tells every usePreference. */
export function writePreference<N extends PreferenceName>(name: N, value: Preference<N>) {
  const definition = definitions[name];
  try {
    localStorage.setItem(definition.key, value);
  } catch {
    // Storage blocked: the choice still applies for this page view.
  }
  if ("attribute" in definition) document.documentElement.dataset[definition.attribute] = value;
  listeners.forEach((listener) => listener());
}
