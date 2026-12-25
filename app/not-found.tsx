import type { Metadata } from "next";

import { Corners } from "@/components/landing/frame";
import { Logo } from "@/components/logo";
import { ArrowLink } from "@/components/ui/arrow-link";

export const metadata: Metadata = {
  title: "Page not found",
  // No robots here: Next adds noindex to every not-found page itself, and a second one only repeats it.
};

/*
 * For URLs that match no route. Kept free of the site shell and of data:
 * Next sends the root not-found tree with every page, so the nav and the
 * catalog sidebar here made every page heavier. Missing things inside the
 * site use app/(site)/not-found.tsx, which has the shell.
 */
export default function NotFound() {
  return (
    <main className="site-theme lp-hatch flex flex-1 flex-col items-center justify-center bg-lp-bg px-4 py-16 text-ink">
      <Logo className="mb-8" />
      <div className="relative w-full max-w-md border border-lp-line bg-lp-panel px-6 py-7 text-center sm:px-8">
        <Corners />
        <p className="font-mono text-[11px] text-ink-muted">404</p>
        <h1 className="mt-2 text-[1.75rem] leading-tight font-medium tracking-[-0.025em] text-balance">
          Haraula hai, khyal gara!
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">The link may be old or mistyped. Start from home or search.</p>
        <div className="mt-6 flex justify-center gap-6">
          <ArrowLink href="/" direction="left">
            Home
          </ArrowLink>
          <ArrowLink href="/search">Search</ArrowLink>
        </div>
      </div>
    </main>
  );
}
