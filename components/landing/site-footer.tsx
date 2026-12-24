import type { Route } from "next";
import Link from "next/link";

import { Frame, Mono } from "@/components/landing/frame";
import { LogoMark } from "@/components/logo";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { legalPages } from "@/components/site/legal";
import { HoverGlide } from "@/components/ui/hover-glide";
import { papersHref } from "@/lib/catalog/explore";
import { classHref, universityHref } from "@/lib/catalog/paths";
import { getNavCatalog } from "@/lib/catalog/queries";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * The framed footer, after langfuse.com. It sits in the middle column, between
 * the side rails, on the landing and on every public page.
 */
export async function SiteFooter({ className }: { className?: string }) {
  // The same first few as the navigation, with a link to each full list.
  const { universities, classes } = await getNavCatalog();
  const columns: { title: string; links: { href: Route; label: string }[]; empty?: string }[] = [
    {
      title: "Browse",
      links: [
        { href: "/overview" as Route, label: "Overview" },
        { href: papersHref, label: "Papers and notes" },
        { href: "/universities" as Route, label: "Universities" },
        { href: "/classes" as Route, label: "School classes" },
        { href: "/search" as Route, label: "Search" },
        { href: "/tools/project-docs" as Route, label: "Project proposal & report writer" },
        { href: "/tools/slides" as Route, label: "Presentation slides" },
      ],
    },
    {
      title: "Universities",
      links: universities.length
        ? [
            ...universities.map((university) => ({ href: universityHref(university.slug), label: university.name })),
            { href: "/universities" as Route, label: "All universities →" },
          ]
        : [],
      empty: "None yet",
    },
    {
      title: "School",
      links: classes.length
        ? [
            ...classes.map((schoolClass) => ({ href: classHref(schoolClass.slug), label: schoolClass.name })),
            { href: "/classes" as Route, label: "All classes →" },
          ]
        : [],
      empty: "None yet",
    },
    {
      title: "Hernehoraa",
      links: [
        { href: "/#how" as Route, label: "How it works" },
        { href: "/#why" as Route, label: "Why Hernehoraa" },
        { href: "/#faq" as Route, label: "FAQ" },
        ...legalPages,
      ],
    },
  ];
  return (
    <div className={cn("lp-hatch border-t border-lp-line px-4 pt-8 pb-10 sm:px-8", className)}>
      <Frame as="footer" className="mx-auto max-w-[860px]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-lp-line px-5 py-4">
          <Link href="/" aria-label={`${site.name}, home`} className="inline-flex items-center text-ink">
            <LogoMark className="h-6" />
          </Link>
          <span className="text-[13px] text-ink-muted">Made for the night before the exam.</span>
        </div>
        <nav aria-label="Footer">
          <HoverGlide items="a[href]" pad={6} className="grid grid-cols-2 gap-8 px-5 py-6 sm:grid-cols-4">
            {columns.map((column) => (
              <div key={column.title} className="min-w-0">
                <Mono className="text-[12px]">{column.title}</Mono>
                <ul className="mt-3 grid gap-2.5">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className="text-[14px] text-ink-soft transition-colors hover:text-ink">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                  {column.links.length === 0 && column.empty ? (
                    <li className="text-[14px] text-ink-muted">{column.empty}</li>
                  ) : null}
                </ul>
              </div>
            ))}
          </HoverGlide>
        </nav>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-lp-line px-5 py-3">
          <Mono className="text-[12px]">{site.name} · free past papers and notes</Mono>
          <ThemeSwitcher />
        </div>
      </Frame>
    </div>
  );
}
