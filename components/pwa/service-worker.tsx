"use client";

import { useEffect } from "react";

/**
 * Registers public/sw.js, which keeps opened pages and papers for offline
 * use. Production only: in development a worker would serve saved pages over
 * hot reloads, so one left behind by a production run on the same port is
 * removed instead.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => registrations.forEach((registration) => void registration.unregister()));
      return;
    }
    // After the page has loaded, so the worker's own downloads (the offline
    // page and its scripts) don't compete with the page on a slow connection.
    const register = () =>
      void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
        // No worker: the site works as before, just not offline.
      });
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);
  return null;
}
