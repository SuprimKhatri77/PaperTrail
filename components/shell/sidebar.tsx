import { Suspense } from "react";

import { SearchButton } from "@/components/site/command-palette";
import { ActiveMarker } from "@/components/ui/active-marker";
import { HoverGlide } from "@/components/ui/hover-glide";
import { Bone } from "@/components/ui/skeletons";
import { listClassStreamCounts, listSchoolClasses, listSubjectCounts, listUniversities } from "@/lib/catalog/queries";
import { cn } from "@/lib/utils";
import { CatalogBoundary } from "./catalog-boundary";
import { CatalogTree, CatalogTreeView, SidebarLinks, SidebarLinksView } from "./catalog-tree";
import { NavSwitch } from "./nav-switch";

/**
 * The left rail: page links and the catalog tree, shared by the desktop rail
 * and the mobile drawer, for visitors who picked the tree over the bar (the
 * switch heads it, level with the page's top bar). The site navigation above
 * it carries the logo and search on desktop, so the search box shows in the
 * drawer only.
 */
export function SiteSidebar() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-lp-line px-4 pr-12 lg:h-11 lg:pr-3">
        <span className="font-mono text-[11px] text-ink-muted">library</span>
        <NavSwitch />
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
            <CatalogBoundary>
              <Suspense fallback={<TreeSkeleton />}>
                <Catalog />
              </Suspense>
            </CatalogBoundary>
          </div>
        </HoverGlide>
      </nav>
    </div>
  );
}

async function Catalog() {
  // Universities, programs and how many subjects each branch has: the
  // subjects themselves load when a branch opens (CatalogTree).
  const [universities, classes, counts, streamCounts] = await Promise.all([
    listUniversities(),
    listSchoolClasses(),
    listSubjectCounts(),
    listClassStreamCounts(),
  ]);
  const streamsOf = Map.groupBy(streamCounts.streams, (stream) => stream.classId);
  const termCounts = (programId: string, termCount: number) =>
    Array.from(
      { length: termCount },
      (_, index) => counts.find((row) => row.programId === programId && row.term === index + 1)?.count ?? 0,
    );
  const tree = {
    universities: universities.map(({ slug, name, shortName, items, programs }) => ({
      slug,
      name,
      shortName,
      items,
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
    classes: classes.map(({ id, slug, name, subjectCount, items }) => ({
      id,
      slug,
      name,
      subjectCount,
      items,
      streams: (streamsOf.get(id) ?? []).map(({ id, slug, name, subjectCount }) => ({ id, slug, name, subjectCount })),
      commonCount: streamCounts.common.find((row) => row.classId === id)?.count ?? 0,
    })),
  };
  return (
    <Suspense fallback={<CatalogTreeView {...tree} pathname={null} />}>
      <CatalogTree {...tree} />
    </Suspense>
  );
}

/** The tree while it loads: both groups, with rows as tall as the tree's links. */
function TreeSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-5" aria-hidden>
      {["universities", "school"].map((label) => (
        <div key={label}>
          <div className="flex h-7 items-center justify-between px-2">
            <span className="font-mono text-[11px] text-ink-muted">{label}</span>
            <span className="px-1 font-mono text-[11px] text-ink-muted">All</span>
          </div>
          <div className="grid grid-cols-1 gap-px">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex h-8 items-center">
                <span className="size-6 shrink-0" />
                <span className="px-2">
                  <Bone className={cn("h-2.5", row % 2 ? "w-24" : "w-32")} />
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
