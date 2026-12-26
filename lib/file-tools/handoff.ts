"use client";

/*
 * "Use in another tool": the files a tool made, held in this tab's memory for the next tool page to pick up (the
 * site navigates without reloading, so the module stays). Taken once; a reload or a new tab starts empty. Nothing
 * is written to storage.
 */

let waiting: { files: File[]; at: number } | null = null;

/** How long files wait for the next tool: long enough for a slow page load, short enough not to surprise later. */
const KEEP_MS = 2 * 60_000;

export function handOff(files: File[]) {
  waiting = { files, at: Date.now() };
}

export function takeHandoff(): File[] {
  const files = waiting && Date.now() - waiting.at < KEEP_MS ? waiting.files : [];
  waiting = null;
  return files;
}
