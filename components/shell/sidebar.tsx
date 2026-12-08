import { Suspense } from "react";

import { SearchButton } from "@/components/site/command-palette";
import { ActiveMarker } from "@/components/ui/active-marker";
import { HoverGlide } from "@/components/ui/hover-glide";
import { listSchoolClasses, listSubjectCounts, listUniversities } from "@/lib/catalog/queries";
import { CatalogTree, CatalogTreeView, SidebarLinks, SidebarLinksView } from "./catalog-tree";

/**
 * The left rail: page links and the catalog tree, shared by the desktop rail
 * and the mobile drawer. The site navigation above it carries the logo and
 * search on desktop, so the title row and search box show in the drawer only.
 */
export function SiteSidebar() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 shrink-0 items-center border-b border-lp-line px-4 pr-12 lg:hidden">
        <span className="font-mono text-[11px] text-ink-muted">library</span>
      </div>
      <div className="px-3 pt-3 lg:hidden">
        <SearchButton className="w-full" />
      </div>
      <nav aria-label="Library" className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 pt-4 pb-6">
        {/* One highlight glides over every link in the rail. */}
        <HoverGlide items="a[href]">
          <ActiveMarker selector='a[aria-current="page"]' />
          <Suspense fallback={<SidebarLinksView pathname={null} />}>
            <SidebarLinks />
          </Suspense>
          <div className="mt-6">
            <Suspense fallback={<TreeSkeleton />}>
              <Catalog />
            </Suspense>
          </div>
        </HoverGlide>
      </nav>
    </div>
  );
}

async function Catalog() {
  // Universities, programs and how many subjects each branch has: the
  // subjects themselves load when a branch opens (CatalogTree).
  const [universities, classes, counts] = await Promise.all([
    listUniversities(),
    listSchoolClasses(),
    listSubjectCounts(),
  ]);
  const termCounts = (programId: string, termCount: number) =>
    Array.from(
      { length: termCount },
      (_, index) => counts.find((row) => row.programId === programId && row.term === index + 1)?.count ?? 0,
    );
  const tree = {
    universities: universities.map(({ slug, name, shortName, programs }) => ({
      slug,
      name,
      shortName,
      programs: programs.map(({ id, slug, name, shortName, termSystem, termCount }) => ({
        id,
        slug,
        name,
        shortName,
        termSystem,
        termCount,
        subjectCounts: termCounts(id, termCount),
      })),
    })),
    classes: classes.map(({ id, slug, name, subjectCount }) => ({ id, slug, name, subjectCount })),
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
