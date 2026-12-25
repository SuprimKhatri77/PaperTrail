import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { OnThisPage } from "@/components/landing/on-this-page";
import { PageBody, PageTitle, SitePage } from "@/components/site/page";
import { RailLinks, RailSection } from "@/components/site/rail";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

/** The privacy, terms and takedown pages: their links, for the footer and each page's "see also". */
export const legalPages = [
  { href: "/privacy" as Route, label: "Privacy" },
  { href: "/terms" as Route, label: "Terms" },
  { href: "/takedown" as Route, label: "Takedown requests" },
] as const;

/** When the wording last changed, shown under each page's title. */
export const legalUpdated = "24 December 2026";

/** A section's anchor: "What we collect" becomes "what-we-collect". */
function slugOf(title: string) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** A legal page: the title band, numbered sections, and a right rail with the contents and the other policies. */
export function LegalPage({
  title,
  description,
  href,
  sections,
}: {
  title: string;
  description: string;
  href: Route;
  sections: { title: string; content: ReactNode }[];
}) {
  const others = legalPages.map((page) => ({ ...page, current: page.href === href }));
  const rail = (
    <>
      <RailSection title="On this page">
        <OnThisPage
          sections={sections.map((section, index) => ({
            id: slugOf(section.title),
            label: `${index + 1}. ${section.title}`,
          }))}
        />
      </RailSection>
      <RailSection title="Other policies">
        <RailLinks links={others} />
      </RailSection>
      <RailSection title="Questions">
        <p className="mb-2 text-[13px] leading-relaxed text-ink-soft">Not sure about something? Write to us.</p>
        <ContactEmail />
      </RailSection>
      <div className="px-5 py-4">
        <span className="font-mono text-[11px] text-ink-muted">Last updated {legalUpdated}</span>
      </div>
    </>
  );

  return (
    <SitePage crumbs={[{ label: title }]} rail={rail}>
      <PageTitle
        title={title}
        description={description}
        meta={<span className="font-mono text-[11px] text-ink-muted">Last updated {legalUpdated}</span>}
      />
      <PageBody className="px-4 py-8 sm:px-6">
        <article className="max-w-3xl text-[15px] leading-relaxed text-ink-soft">
          {sections.map((section, index) => (
            <LegalSection key={section.title} number={index + 1} title={section.title} first={index === 0}>
              {section.content}
            </LegalSection>
          ))}
        </article>
        {/* The rail is hidden below xl, so the other policies move down here. */}
        <nav aria-label="Other policies" className="mt-10 max-w-3xl border-t border-line pt-5 text-sm xl:hidden">
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {others
              .filter((page) => !page.current)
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

/** One numbered, titled part of a legal page; a hairline separates it from the one above. */
function LegalSection({
  number,
  title,
  first,
  children,
}: {
  number: number;
  title: string;
  first: boolean;
  children: ReactNode;
}) {
  return (
    <section id={slugOf(title)} className={cn("grid scroll-mt-20 gap-3 pb-6", !first && "border-t border-line pt-6")}>
      <h2 className="text-lg font-medium tracking-[-0.01em] text-ink">
        <span className="mr-2 font-mono text-ink-muted">{number}.</span>
        {title}
      </h2>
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
