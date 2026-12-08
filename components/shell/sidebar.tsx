import Link from "next/link";
import { Suspense } from "react";

import { LogoMark } from "@/components/logo";
import { SearchButton } from "@/components/site/command-palette";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { listSchoolClasses, listUniversities } from "@/lib/catalog/queries";
import { site } from "@/lib/site";
import { CatalogTree, CatalogTreeView, SidebarLinks, SidebarLinksView } from "./catalog-tree";

/** Sidebar content, shared by the desktop sidebar and the mobile drawer. */
export function SiteSidebar() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center border-b border-line px-4">
        <Link href="/" className="inline-flex items-center gap-2 rounded-sm text-sm font-semibold tracking-[-0.01em]">
          <LogoMark className="h-[18px]" />
          {site.name}
        </Link>
      </div>
      <div className="px-3 pt-3 pb-1">
        <SearchButton className="w-full" />
      </div>
      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto px-3 pt-2 pb-4">
        <Suspense fallback={<SidebarLinksView pathname={null} />}>
          <SidebarLinks />
        </Suspense>
        <div className="mt-5">
          <Suspense fallback={<TreeSkeleton />}>
            <Catalog />
          </Suspense>
        </div>
      </nav>
      <div className="flex shrink-0 items-center justify-between border-t border-line px-3 py-2.5">
        <span className="text-xs text-ink-muted">Theme</span>
        <ThemeSwitcher />
      </div>
    </div>
  );
}

async function Catalog() {
  const [universities, classes] = await Promise.all([listUniversities(), listSchoolClasses()]);
  const tree = {
    universities: universities.map(({ slug, name, shortName, programs }) => ({
      slug,
      name,
      shortName,
      programs: programs.map(({ slug, name, shortName, termSystem, termCount }) => ({
        slug,
        name,
        shortName,
        termSystem,
        termCount,
      })),
    })),
    classes: classes.map(({ slug, name }) => ({ slug, name })),
  };
  return (
    <Suspense fallback={<CatalogTreeView {...tree} pathname={null} />}>
      <CatalogTree {...tree} />
    </Suspense>
  );
}

function TreeSkeleton() {
  return (
    <div className="grid gap-2 px-2" aria-hidden>
      <span className="skeleton mb-1 block h-3 w-20" />
      {[0, 1, 2, 3].map((row) => (
        <span key={row} className="skeleton block h-4" style={{ width: `${80 - row * 12}%` }} />
      ))}
    </div>
  );
}
