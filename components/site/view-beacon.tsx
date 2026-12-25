"use client";

import { useEffect } from "react";

/** Counts a view of a resource once it is on screen. Renders nothing. */
export function ViewBeacon({ resourceId }: { resourceId: string }) {
  useEffect(() => {
    sendCounterBeacon(resourceId, "view");
  }, [resourceId]);
  return null;
}

/**
 * How long a visitor's repeat view or download of the same resource is left uncounted. The server dedupes on the same
 * windows (DEDUPE_SECONDS in lib/catalog/counters.ts); skipping the beacon here saves the request and its function run
 * when a feed scroll or j/k peek passes the same paper again.
 */
const dedupeMs = { view: 30 * 60_000, download: 10 * 60_000 } as const;

/** True once per window per tab session; storage that throws (private mode, quota) just sends every time. */
function firstInWindow(resourceId: string, event: "view" | "download") {
  try {
    const key = `hh-counted:${event}:${resourceId}`;
    const last = Number(sessionStorage.getItem(key));
    if (last && Date.now() - last < dedupeMs[event]) return false;
    sessionStorage.setItem(key, String(Date.now()));
  } catch {
    // Fall through and send.
  }
  return true;
}

export function sendCounterBeacon(resourceId: string, event: "view" | "download") {
  if (!firstInWindow(resourceId, event)) return;
  const url = `/api/resources/${resourceId}/${event}`;
  try {
    if (navigator.sendBeacon?.(url)) return;
    void fetch(url, { method: "POST", keepalive: true }).catch(() => {});
  } catch {
    // Counting is best effort.
  }
}
