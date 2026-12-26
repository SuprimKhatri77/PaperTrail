"use client";

import { uniqueNames } from "./files";
import { zip } from "./zip";

/*
 * Getting results out of the tab: a download, the phone's share sheet (straight into WhatsApp, Drive, Gmail), or
 * one zip for many files. Nothing is sent anywhere by us.
 */

export type Made = { blob: Blob; name: string };

export function download({ blob, name }: Made) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), { href: url, download: name, rel: "noopener" });
  document.body.append(link);
  link.click();
  link.remove();
  // Safari starts the download after click() returns; revoking at once can cancel it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function asFiles(items: Made[]) {
  const names = uniqueNames(items.map((item) => item.name));
  return items.map((item, index) => new File([item.blob], names[index]!, { type: item.blob.type }));
}

/** Whether the share sheet takes these files (phones mostly; desktop Chrome on Windows and macOS Safari too). */
export function canShare(items: Made[]) {
  if (typeof navigator === "undefined" || !navigator.canShare || items.length === 0) return false;
  try {
    return navigator.canShare({ files: asFiles(items) });
  } catch {
    return false;
  }
}

/** The share sheet; false when the visitor closed it or it failed, so the caller can fall back to download. */
export async function share(items: Made[]) {
  try {
    await navigator.share({ files: asFiles(items) });
    return true;
  } catch (error) {
    // Closing the sheet is an AbortError: not a failure worth a message.
    if (error instanceof DOMException && error.name === "AbortError") return true;
    return false;
  }
}

/** Many files as one zip download; one file downloads as itself. */
export async function downloadAll(items: Made[], zipName: string) {
  if (items.length === 1) return download(items[0]!);
  const names = uniqueNames(items.map((item) => item.name));
  const entries = await Promise.all(
    items.map(async (item, index) => ({ name: names[index]!, bytes: new Uint8Array(await item.blob.arrayBuffer()) })),
  );
  download({ blob: new Blob([zip(entries)], { type: "application/zip" }), name: zipName });
}
