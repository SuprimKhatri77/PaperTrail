import type { Route } from "next";
import Link from "next/link";

import { Frame, Mono } from "@/components/landing/frame";
import { LogoMark } from "@/components/logo";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { legalPages } from "@/components/site/legal";
import { ReportProblem } from "@/components/site/report-problem";
import { HoverGlide } from "@/components/ui/hover-glide";
import { papersHref } from "@/lib/catalog/explore";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

type FooterLink = { href: string; label: string };

/*
 * Three short groups. The universities and classes themselves are in the
 * navigation's menus and on /universities and /classes, so the footer only
 * links those lists. The legal pages sit in the bottom bar.
 */
const columns: { title: string; links: FooterLink[] }[] = [
  {
    title: "Papers",
    links: [
      { href: papersHref, label: "Papers and notes" },
      { href: "/universities", label: "Universities" },
      { href: "/classes", label: "School classes" },
      { href: "/search", label: "Search" },
    ],
  },
  {
    title: "Tools",
    links: [
      { href: "/proposal-report", label: "Project & internship report writer" },
      { href: "/slides", label: "Presentation slides" },
      { href: "/tools/compress-image", label: "Compress a photo" },
      { href: "/tools/image-to-pdf", label: "Photos to PDF" },
      { href: "/tools", label: "All free tools" },
    ],
  },
  {
    title: "Hernehoraa",
    links: [
      { href: "/pricing", label: "Pricing" },
      { href: "/#how", label: "How it works" },
      { href: "/#faq", label: "FAQ" },
      { href: `mailto:${site.email}`, label: "Contact" },
    ],
  },
];

function FooterLinkItem({ href, label, className }: FooterLink & { className?: string }) {
  const classes = cn("text-ink-soft transition-colors hover:text-ink", className);
  // mailto: isn't a route; a plain anchor keeps Link from prefetching it.
  return href.startsWith("mailto:") ? (
    <a href={href} className={classes}>
      {label}
    </a>
  ) : (
    // The footer repeats the nav and sidebar, and its legal pages are rarely the next click: no prefetch, so a
    // visit on metered data doesn't fetch every page it links to.
    <Link href={href as Route} prefetch={false} className={classes}>
      {label}
    </Link>
  );
}

/**
 * The framed footer, after langfuse.com. It sits in the middle column, between
 * the side rails, on the landing and on every public page.
 */
export function SiteFooter({ className }: { className?: string }) {
  return (
    <div className={cn("lp-hatch border-t border-lp-line px-4 pt-8 pb-10 sm:px-8", className)}>
      <Frame as="footer" className="mx-auto max-w-[860px]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-lp-line px-5 py-4">
          <Link
            href="/"
            prefetch={false}
            aria-label={`${site.name}, home`}
            className="inline-flex items-center text-ink"
          >
            <LogoMark className="h-6" />
          </Link>
          <span className="text-[13px] text-ink-muted">Made for the night before the exam.</span>
        </div>
        <nav aria-label="Footer">
          <HoverGlide items="a[href]" pad={6} className="grid grid-cols-2 gap-x-8 gap-y-7 px-5 py-6 sm:grid-cols-3">
            {columns.map((column, index) => (
              // On phones, the long first group takes the left column and the two short ones stack on the right.
              <div key={column.title} className={cn("min-w-0", index === 0 && "max-sm:row-span-2")}>
                <Mono className="text-[12px]">{column.title}</Mono>
                <ul className="mt-3 grid gap-2.5">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <FooterLinkItem {...link} className="text-[14px]" />
                    </li>
                  ))}
                  {index === columns.length - 1 ? (
                    <li>
                      <ReportProblem className="text-[14px] text-ink-soft transition-colors hover:text-ink" />
                    </li>
                  ) : null}
                </ul>
              </div>
            ))}
          </HoverGlide>
        </nav>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-lp-line px-5 py-3">
          <nav aria-label="Legal">
            <HoverGlide items="a[href]" pad={4} className="flex flex-wrap items-center gap-x-5 gap-y-2">
              {/* Its own line on phones: with it, the three links need ~334 px and wrap even at 402 px (iPhone 17). */}
              <Mono className="basis-full text-[12px] sm:basis-auto">© {site.name}</Mono>
              {legalPages.map((page) => (
                <FooterLinkItem key={page.href} {...page} className="text-[13px]" />
              ))}
            </HoverGlide>
          </nav>
          <ThemeSwitcher />
        </div>
      </Frame>
    </div>
  );
}
