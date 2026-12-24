"use client";

import { useSyncExternalStore } from "react";

const query = "(min-width: 640px)";

function subscribe(onChange: () => void) {
  const list = window.matchMedia(query);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

/**
 * The PDF in an iframe, on screens from `sm` up only. A `display: none`
 * iframe still fetches its src in Chrome, even with `loading="lazy"`, so on
 * phones (which get a card with an Open PDF button instead) it is never in
 * the DOM. The server and the first client render have no iframe either; a
 * same-sized placeholder, shown from `sm` up, keeps the layout from jumping
 * when it appears.
 */
export function PdfFrame({ src, title, className }: { src: string; title: string; className: string }) {
  const wide = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
  if (!wide) return <div aria-hidden className={className} />;
  return <iframe src={src} title={title} loading="lazy" className={className} />;
}
