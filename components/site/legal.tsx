import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { PageBody, PageTitle, SitePage } from "@/components/site/page";
import { site } from "@/lib/site";

/** The privacy, terms and takedown pages: their links, for the footer and each page's "see also". */
export const legalPages = [
  { href: "/privacy" as Route, label: "Privacy" },
  { href: "/terms" as Route, label: "Terms" },
  { href: "/takedown" as Route, label: "Takedown requests" },
] as const;

/** When the wording last changed, shown under each page's title. */
export const legalUpdated = "24 December 2026";

/** A legal page: the title band, then readable prose, then links to the other two. */
export function LegalPage({
  title,
  description,
  href,
  children,
}: {
  title: string;
  description: string;
  href: Route;
  children: ReactNode;
}) {
  return (
    <SitePage crumbs={[{ label: title }]}>
      <PageTitle
        title={title}
        description={description}
        meta={<span className="font-mono text-[11px] text-ink-muted">Last updated {legalUpdated}</span>}
      />
      <PageBody className="px-4 py-8 sm:px-6">
        <article className="grid max-w-2xl gap-8 text-[15px] leading-relaxed text-ink-soft">{children}</article>
        <nav aria-label="Other policies" className="mt-10 max-w-2xl border-t border-line pt-5 text-sm">
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {legalPages
              .filter((page) => page.href !== href)
              .map((page) => (
                <li key={page.href}>
                  <Link href={page.href} className="text-ink underline underline-offset-4 hover:text-ink-soft">
                    {page.label}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
      </PageBody>
    </SitePage>
  );
}

/** One titled part of a legal page. */
export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-medium tracking-[-0.01em] text-ink">{title}</h2>
      {children}
    </section>
  );
}

/** A plain list inside a legal section. */
export function LegalList({ children }: { children: ReactNode }) {
  return <ul className="grid list-disc gap-1.5 pl-5 marker:text-ink-muted">{children}</ul>;
}

/** The contact address as a mail link, with an optional subject line. */
export function ContactEmail({ subject }: { subject?: string }) {
  const href = `mailto:${site.email}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`;
  return (
    <a href={href} className="font-medium text-ink underline underline-offset-4 hover:text-ink-soft">
      {site.email}
    </a>
  );
}
