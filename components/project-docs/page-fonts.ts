/*
 * The fonts to have in before pagedjs measures the pages. pagedjs itself
 * (Chunker.loadFonts) loads every font the page has declared, used or not.
 * Once a canvas has opened, that includes all of Excalidraw's: some 280 files
 * from its CDN, most of them Chinese subsets. The pages never use them, but
 * the next layout waited for every one. Under load, or on a slow connection,
 * that kept "Laying out pages…" up for half a minute or more. Only the fonts
 * the pages are set in need to be loaded.
 */

/** A family name as the css and a FontFace write it: without quotes. */
const unquoted = (family: string) => family.trim().replace(/^(["'])(.*)\1$/, "$2");

/**
 * The font families named in `css`, with each `var(--name, fallback)` read
 * through `variable` (e.g. next/font's `--font-tinos`) or its fallback.
 */
export function pageFontFamilies(css: string, variable: (name: string) => string) {
  const resolved = css.replace(
    /var\(\s*(--[\w-]+)\s*(?:,([^)]*))?\)/g,
    (_, name: string, fallback?: string) => variable(name).trim() || fallback || "",
  );
  const families = new Set<string>();
  for (const [, list] of resolved.matchAll(/font-family\s*:\s*([^;}]+)/g)) {
    for (const family of list.split(",")) if (unquoted(family)) families.add(unquoted(family));
  }
  return families;
}

/**
 * Loads the page's fonts that `css` uses (its variables read on `stage`),
 * in place of pagedjs's Chunker.loadFonts. Like it, a font that fails only
 * warns: the pages are laid out in the next one.
 */
export async function loadPageFonts(css: string, stage: HTMLElement) {
  const style = getComputedStyle(stage);
  const families = pageFontFamilies(css, (name) => style.getPropertyValue(name));
  const loading: Promise<unknown>[] = [];
  document.fonts.forEach((face) => {
    if (face.status === "loaded" || !families.has(unquoted(face.family))) return;
    loading.push(face.load().catch(() => console.warn("Failed to preload font-family:", face.family)));
  });
  await Promise.all(loading);
}
