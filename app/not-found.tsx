import { ArrowLeft } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ButtonLink } from "@/components/ui/button";
import { Mark } from "@/components/ui/mark";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="hatch flex flex-1 items-center">
        <div className="mx-auto w-full max-w-xl px-4 py-24 text-center sm:px-6">
          <p className="font-mono text-sm text-ink-muted">404</p>
          <h1 className="mt-3 text-3xl font-medium tracking-[-0.02em] sm:text-4xl">
            This page is <Mark>off the trail</Mark>
          </h1>
          <p className="mt-4 text-ink-soft">
            The link may be old, or the paper was moved to another subject.
          </p>
          <ButtonLink href="/" variant="secondary" className="mt-8">
            <ArrowLeft size={16} aria-hidden />
            Back to home
          </ButtonLink>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
