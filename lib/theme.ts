export const THEME_STORAGE_KEY = "theme";
export const themes = ["system", "light", "dark"] as const;
export type ThemePreference = (typeof themes)[number];

/** The mobile browser bar's colour: the public pages' paper (--lp-bg in globals.css). */
export const themeColors = { light: "#f5f5f0", dark: "#0c0c0b" } as const;
const THEME_BAR_ID = "theme-bar";

/**
 * Runs before first paint: resolves the stored preference (or the OS
 * setting) to data-theme on <html>, so there is no flash of the wrong theme.
 * It also adds a theme-color tag for the browser bar's colour, for the first
 * paint; once React runs, ThemeBar (components/theme-switcher.tsx) renders
 * the lasting one. (Next's metadata themeColor can only follow the OS
 * setting, not a chosen theme, so the site doesn't set it.)
 */
export const themeScript = `(function(){var d=false;try{var p=localStorage.getItem("${THEME_STORAGE_KEY}");d=p==="dark"||(p!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches)}catch(e){}document.documentElement.dataset.theme=d?"dark":"light";var m=document.createElement("meta");m.name="theme-color";m.id="${THEME_BAR_ID}";m.content=d?"${themeColors.dark}":"${themeColors.light}";document.head.prepend(m)})()`;

/** Sets data-theme and the browser bar's colour, when the theme switcher changes the theme. */
export function applyTheme(theme: "light" | "dark") {
  document.documentElement.dataset.theme = theme;
  const bar = document.getElementById(THEME_BAR_ID);
  if (bar instanceof HTMLMetaElement) bar.content = themeColors[theme];
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): "light" | "dark" {
  if (preference === "system") return systemPrefersDark ? "dark" : "light";
  return preference;
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === "string" && themes.includes(value as ThemePreference);
}
