"use client";

import { useEffect } from "react";

/** Counts a view of a resource once it is on screen. Renders nothing. */
export function ViewBeacon({ resourceId }: { resourceId: string }) {
  useEffect(() => {
    sendCounterBeacon(resourceId, "view");
  }, [resourceId]);
  return null;
}

export function sendCounterBeacon(resourceId: string, event: "view" | "download") {
  const url = `/api/resources/${resourceId}/${event}`;
  try {
    if (navigator.sendBeacon?.(url)) return;
    void fetch(url, { method: "POST", keepalive: true }).catch(() => {});
  } catch {
    // Counting is best effort.
  }
}
