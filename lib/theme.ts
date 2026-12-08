export const THEME_STORAGE_KEY = "theme";
export const themes = ["system", "light", "dark"] as const;
export type ThemePreference = (typeof themes)[number];

/**
 * Runs before first paint: resolves the stored preference (or the OS
 * setting) to data-theme on <html>, so there is no flash of the wrong theme.
 */
export const themeScript = `(function(){try{var p=localStorage.getItem("${THEME_STORAGE_KEY}");var d=p==="dark"||(p!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){document.documentElement.dataset.theme="light"}})()`;

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): "light" | "dark" {
  if (preference === "system") return systemPrefersDark ? "dark" : "light";
  return preference;
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === "string" && themes.includes(value as ThemePreference);
}
