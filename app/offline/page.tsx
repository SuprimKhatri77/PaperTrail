import type { Metadata } from "next";

import { Corners } from "@/components/landing/frame";
import { Logo } from "@/components/logo";
import { SavedOffline } from "@/components/pwa/saved-offline";

export const metadata: Metadata = {
  title: "Offline",
  robots: { index: false },
};

/*
 * What the service worker (public/sw.js) shows for a page it has no copy of
 * while there is no network. Saved when the worker installs, so like the root
 * not-found page it has no site shell and no data: the list of saved pages
 * and papers is read from the browser's cache.
 */
export default function OfflinePage() {
  return (
    <main className="site-theme lp-hatch flex flex-1 flex-col items-center bg-lp-bg px-4 py-12 text-ink sm:py-16">
      <Logo className="mb-8" />
      <div className="relative w-full max-w-xl border border-lp-line bg-lp-panel px-5 py-7 sm:px-8">
        <Corners />
        <p className="font-mono text-[11px] text-ink-muted">Offline</p>
        <h1 className="mt-2 text-[1.75rem] leading-tight font-medium tracking-[-0.025em] text-balance">
          Data sakiyo? The papers you opened are still here.
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          This page needs the internet, but the pages and papers you opened before are saved on this device. Open one
          below, or try again once you&rsquo;re back online.
        </p>
        <SavedOffline />
      </div>
    </main>
  );
}
