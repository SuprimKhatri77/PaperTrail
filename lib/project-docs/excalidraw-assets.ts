/*
 * Tells Excalidraw to load its fonts from /excalidraw/fonts (copied there by
 * scripts/copy-excalidraw-assets.ts) instead of esm.sh. Import this before
 * "@excalidraw/excalidraw": it reads the global when it first loads a font.
 */
declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string | string[];
  }
}

if (typeof window !== "undefined") window.EXCALIDRAW_ASSET_PATH = "/excalidraw/";

export {};
