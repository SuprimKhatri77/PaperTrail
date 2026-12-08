import { MagnifyingGlass } from "@phosphor-icons/react/ssr";
import type { Route } from "next";
import Link from "next/link";

import { Logo } from "@/components/logo";
import { Kbd } from "@/components/ui/kbd";
import { classesHref, universitiesHref } from "@/lib/catalog/paths";

const links = [
  { href: universitiesHref, label: "Universities" },
  { href: classesHref, label: "School" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-md supports-[backdrop-filter]:bg-paper/75">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4 sm:gap-6 sm:px-6">
        <Logo />
        <nav aria-label="Browse" className="flex items-center gap-0.5 text-sm">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-md px-2 py-1.5 text-ink-soft transition-colors hover:bg-sunken hover:text-ink sm:px-2.5"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <Link
          href={"/search" as Route}
          aria-label="Search papers and notes"
          className="ml-auto inline-flex h-8 items-center gap-2 rounded-md border border-line bg-surface px-2 text-sm text-ink-muted transition-colors hover:border-line-strong hover:text-ink sm:w-56 sm:px-2.5"
        >
          <MagnifyingGlass size={15} aria-hidden />
          <span className="hidden sm:inline">Search</span>
          <Kbd className="ml-auto hidden sm:inline-flex">⌘K</Kbd>
        </Link>
      </div>
    </header>
  );
}
