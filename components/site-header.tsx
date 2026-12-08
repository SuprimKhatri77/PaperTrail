import Link from "next/link";

import { Logo } from "@/components/logo";
import { SearchButton } from "@/components/site/command-palette";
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
        <SearchButton />
      </div>
    </header>
  );
}
