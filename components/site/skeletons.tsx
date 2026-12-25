import type { ReactNode } from "react";

import { mainCell, PageBody, PageRail, PageTitle, StatStrip, topBarClasses } from "@/components/site/page";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { Card } from "@/components/ui/card";
import { Bone, ButtonSkeleton, type ColumnSkeleton, TableSkeleton, ToolbarSkeleton } from "@/components/ui/skeletons";
import { classesHref, universitiesHref } from "@/lib/catalog/paths";
import { cn } from "@/lib/utils";

/*
 * Loading states for public pages, built from the same parts as the pages
 * (top bar, title band, stat strip, list toolbar, tables, rail) so nothing
 * moves when the data arrives. What's known before loading (the first
 * breadcrumb, column names, tab and section titles) shows as is; only the
 * data is drawn as grey bars. The admin's loading states work the same way
 * (components/admin/skeletons.tsx).
 *
 *   <SitePageSkeleton crumbs={[{ label: "Universities", href }, null]} meta={2} stats={[…]} rail={…}>
 *     <ToolbarSkeleton placeholder="Search programs" />
 *     <TableSkeleton columns={[{ label: "Program" }, …]} />
 *   </SitePageSkeleton>
 */

/** A known crumb, or null for one whose name is loading. */
type CrumbSkeleton = { label: string; href?: string } | null;

/** One block of the right rail while it loads (see components/site/rail.tsx). */
export type RailSectionSkeleton = {
  /** Known title; leave it out when the title names the page ("Semester 1 subjects"). */
  title?: string;
  /**
   * Rows in it: sibling links, popular or new items (a title over two lines and a mono line),
   * label–value pairs (a paper's details), or a subject's other papers (a title and its files).
   */
  kind: "links" | "items" | "pairs" | "papers";
  rows: number;
  /** The "All" link on the right of the title. */
  link?: boolean;
};

/** A whole page: top bar, title band, optional stats and rail, then the content. */
export function SitePageSkeleton({
  crumbs = [],
  actions,
  title,
  longTitle = false,
  description,
  meta = 0,
  stats,
  rail,
  children,
}: {
  crumbs?: CrumbSkeleton[];
  /** Controls on the right of the top bar. */
  actions?: ReactNode;
  /** Known title; loads otherwise. */
  title?: string;
  /** A loading title that's usually long ("Bachelor of …"): two lines on phones. */
  longTitle?: boolean;
  /** Known text, or `true` for a description that's loading. */
  description?: ReactNode;
  /** How many badges sit above the title. */
  meta?: number;
  /** Stat labels; their values load. */
  stats?: string[];
  rail?: RailSectionSkeleton[];
  children?: ReactNode;
}) {
  return (
    <>
      <main className={mainCell} aria-busy>
        <header className={topBarClasses}>
          <SidebarToggle className="nav-bar:hidden" />
          <span aria-hidden className="h-4 w-px shrink-0 bg-line nav-bar:hidden lg:hidden" />
          <CrumbsSkeleton crumbs={crumbs} />
          {actions ? (
            <div aria-hidden className="flex shrink-0 items-center gap-1.5">
              {actions}
            </div>
          ) : null}
        </header>
        <div className="flex w-full flex-1 flex-col" aria-hidden>
          <PageTitle
            title={
              title ?? (
                <>
                  <Bone className="h-[0.8em] w-72" />
                  {longTitle ? (
                    <>
                      {" "}
                      <Bone className="h-[0.8em] w-40 sm:hidden" />
                    </>
                  ) : null}
                </>
              )
            }
            meta={
              meta
                ? Array.from({ length: meta }, (_, index) => (
                    // A public badge is a dot and a line of 13px text.
                    <span key={index} className="inline-flex h-[1lh] items-center gap-1.5 text-[13px]">
                      <span className="size-1 shrink-0 rounded-full bg-ink-muted opacity-45" />
                      <Bone className={cn("h-2.5", index === 0 ? "w-14" : "w-10")} />
                    </span>
                  ))
                : undefined
            }
            description={description === true ? <Bone className="h-3.5 w-80" /> : description}
          />
          {stats ? (
            <StatStrip items={stats.map((label) => ({ label, value: <Bone className="my-[3px] h-4 w-10" /> }))} />
          ) : null}
          {children}
        </div>
      </main>
      {rail ? <RailSkeleton sections={rail} /> : null}
    </>
  );
}

/** The breadcrumbs, as the top bar's Breadcrumbs draws them (compact: the last two on phones). */
function CrumbsSkeleton({ crumbs }: { crumbs: CrumbSkeleton[] }) {
  return (
    <ol
      aria-hidden
      className="ml-1 flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 text-[13px] text-ink-muted lg:ml-0 max-sm:[&>li:not(:nth-last-child(-n+2))]:hidden max-sm:[&>li:nth-last-child(2)>span:first-child]:hidden"
    >
      {crumbs.map((crumb, index) => (
        <li key={index} className="inline-flex min-w-0 items-center gap-1.5">
          {index > 0 ? <span className="text-line-strong">/</span> : null}
          {crumb ? (
            <span className={cn("truncate", !crumb.href && "font-medium text-ink")}>{crumb.label}</span>
          ) : (
            <Bone className={index === crumbs.length - 1 ? "w-28" : "w-16"} />
          )}
        </li>
      ))}
    </ol>
  );
}

function RailSkeleton({ sections }: { sections: RailSectionSkeleton[] }) {
  const activity = sections.some((section) => section.kind === "items");
  return (
    <PageRail>
      <div aria-hidden>
        {sections.map((section, index) => (
          <section key={index} className="border-b border-lp-line px-5 py-4 last:border-b-0">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="text-[13px] font-medium text-ink">{section.title ?? <Bone className="w-32" />}</h2>
              {section.link ? (
                <span className="font-mono text-[11px] text-ink-muted underline underline-offset-2">All</span>
              ) : null}
            </div>
            <RailRows section={section} />
          </section>
        ))}
        {activity ? (
          <div className="px-5 py-4">
            <span className="font-mono text-[11px] text-ink-muted">Open in the papers explorer →</span>
          </div>
        ) : null}
      </div>
    </PageRail>
  );
}

function RailRows({ section }: { section: RailSectionSkeleton }) {
  const rows = Array.from({ length: section.rows }, (_, row) => row);
  if (section.kind === "links") {
    return (
      <ul className="border-l border-lp-line">
        {rows.map((row) => (
          <li key={row} className="flex h-[calc(1lh+0.75rem)] items-center justify-between gap-3 pl-3 text-[13px]">
            <Bone className={cn("h-2.5", row % 3 === 1 ? "w-24" : "w-32")} />
            <Bone className="h-2 w-4" />
          </li>
        ))}
      </ul>
    );
  }
  if (section.kind === "papers") {
    return (
      <ul className="-mx-2 space-y-0.5">
        {rows.map((row) => (
          <li key={row} className="px-2 py-1.5">
            <span className="flex h-[1lh] items-center text-[13px]">
              <Bone className={cn("h-2.5", row % 2 ? "w-24" : "w-32")} />
            </span>
            <span className="flex h-[1lh] items-center font-mono text-[11px]">
              <Bone className="h-2 w-24" />
            </span>
          </li>
        ))}
      </ul>
    );
  }
  if (section.kind === "pairs") {
    return (
      <dl className="space-y-2 text-xs">
        {rows.map((row) => (
          <div key={row} className="flex h-[1lh] items-center justify-between gap-4">
            <Bone className="h-2.5 w-14" />
            <Bone className={cn("h-2.5", row % 2 ? "w-12" : "w-20")} />
          </div>
        ))}
      </dl>
    );
  }
  return (
    <ul className="grid gap-3">
      {rows.map((row) => (
        // Most titles ("Subject · 2024 Fall regular") take two lines of the narrow rail.
        <li key={row}>
          <span className="block text-[13px] leading-snug">
            <span className="flex h-[1lh] items-center">
              <Bone className="h-2.5 w-40" />
            </span>
            <span className="flex h-[1lh] items-center">
              <Bone className={cn("h-2.5", row % 2 ? "w-16" : "w-24")} />
            </span>
          </span>
          <span className="flex h-[1lh] items-center">
            <Bone className="h-2 w-14" />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** "Most viewed in …" and "Recently added", as PlaceActivity draws them. */
export const activityRail: RailSectionSkeleton[] = [
  { kind: "items", rows: 5, link: true },
  { title: "Recently added", kind: "items", rows: 4, link: true },
];

// ------------------------------------------------------------ subject lists

const subjectColumns: ColumnSkeleton[] = [
  { label: "Subject" },
  { label: "Code", className: "w-32", bar: "w-16" },
  { label: "Papers", num: true, className: "w-24", bar: "w-5" },
  { label: "Notes", num: true, className: "w-24", bar: "w-5" },
];

/** SubjectTable or GroupedSubjectTable (`group` names the group filter, e.g. "Semester") while loading. */
export function SubjectTableSkeleton({ rows = 5, group }: { rows?: number; group?: string }) {
  return (
    <>
      <ToolbarSkeleton placeholder="Search by subject name or code" filters={group ? [group] : []} />
      <TableSkeleton columns={subjectColumns} rows={rows} minWidth={320} groupEvery={group ? 3 : undefined} />
    </>
  );
}

// ------------------------------------------------------- subjects and papers

type PlaceKind = "program" | "class";

/** Breadcrumbs above a subject (and its papers): the list page is known, the rest loads. */
function subjectCrumbs(kind: PlaceKind, extra = 0): CrumbSkeleton[] {
  const first =
    kind === "program" ? { label: "Universities", href: universitiesHref } : { label: "School", href: classesHref };
  // University, program, term, subject; or class, subject.
  return [first, ...Array.from({ length: (kind === "program" ? 4 : 2) + extra }, () => null)];
}

/** The sibling subjects, then what's popular and new: SubjectRail. */
const subjectRail: RailSectionSkeleton[] = [{ kind: "links", rows: 4 }, ...activityRail];

/** A subject page: title band, the papers / notes / syllabus tabs and the first paper. */
export function SubjectViewSkeleton({ kind }: { kind: PlaceKind }) {
  return (
    <SitePageSkeleton
      crumbs={subjectCrumbs(kind)}
      // Code, university, program and term (or class), then the counts.
      meta={kind === "program" ? 6 : 3}
      description
      rail={[{ title: "On this page", kind: "links", rows: 8 }, ...subjectRail]}
    >
      <div className="flex flex-wrap items-end justify-between gap-x-4 border-b border-line px-4 pt-2 sm:px-6">
        <div className="relative -mb-px flex">
          {["Question papers", "Notes", "Syllabus"].map((label, index) => (
            <span
              key={label}
              className={cn(
                "relative flex h-11 items-center gap-2 px-3 text-[14px] first:pl-0",
                index === 0 ? "text-ink" : "text-ink-muted",
              )}
            >
              {label}
              <Bone className="h-2 w-3" />
              {index === 0 ? <span className="absolute inset-x-0 bottom-0 h-0.5 bg-ink" /> : null}
            </span>
          ))}
        </div>
        <div className="hidden pb-3 text-xs text-ink-muted sm:block">
          <kbd className="font-mono">j</kbd> / <kbd className="font-mono">k</kbd> next and previous
        </div>
      </div>
      <div className="grid gap-8 px-4 py-6 sm:px-6">
        {/* The year links that stand in for the rail's index on narrower screens. */}
        <div className="-mb-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12px] xl:hidden">
          {[0, 1, 2, 3, 4].map((index) => (
            <span key={index} className="flex h-[1lh] items-center">
              <Bone className="h-2.5 w-8" />
            </span>
          ))}
        </div>
        <div>
          <div className="flex h-9 items-center gap-2">
            <Bone className="h-3 w-10" />
            <Bone className="h-2 w-12" />
          </div>
          <div className="lp-tree [--tree-mid:1.375rem]">
            <div className="border border-line bg-surface">
              <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-1.5 pr-1.5 pl-4">
                <span className="flex h-[1lh] items-center text-[14px]">
                  <Bone className="h-3 w-28" />
                </span>
                <span className="flex h-[1lh] items-center font-mono text-[11px]">
                  <Bone className="h-2 w-32" />
                </span>
                <span className="ml-auto flex items-center gap-1 text-xs font-medium text-ink-muted">
                  <span className="inline-flex h-7 items-center gap-1.5 px-2.5 max-sm:hidden">
                    <span className="size-4" />
                    Full screen
                  </span>
                  <span className="inline-flex h-7 items-center gap-1.5 px-2.5">
                    <span className="size-4" />
                    Download
                  </span>
                  <span className="inline-flex h-7 items-center gap-1.5 px-2.5">
                    Open
                    <span className="size-[13px]" />
                  </span>
                </span>
              </div>
              <FileCardSkeleton />
              <div className="hidden bg-sunken/40 sm:block sm:h-[78vh] sm:max-h-[1100px]" />
            </div>
          </div>
        </div>
      </div>
    </SitePageSkeleton>
  );
}

const details: RailSectionSkeleton = { title: "Details", kind: "pairs", rows: 7 };
// "More from <subject>": up to eight of its other papers and notes.
const more: RailSectionSkeleton = { kind: "papers", rows: 8 };

/** A paper or note page: its buttons, title band and the PDF viewer. */
export function ResourceViewSkeleton({ kind }: { kind: PlaceKind }) {
  return (
    <SitePageSkeleton
      crumbs={subjectCrumbs(kind, 1)}
      actions={
        <>
          <span className="max-sm:hidden">
            <ButtonSkeleton variant="secondary">
              <span className="size-4" />
              Full screen
            </ButtonSkeleton>
          </span>
          <ButtonSkeleton>
            <span className="size-4" />
            Download
          </ButtonSkeleton>
          <ButtonSkeleton variant="secondary">
            <span className="size-4" />
            Copy link
          </ButtonSkeleton>
        </>
      }
      meta={2}
      rail={[details, more, ...subjectRail]}
    >
      <PageBody>
        <div className="min-w-0 lg:min-h-[75vh]">
          <FileCardSkeleton />
          <div className="hidden h-[75vh] rounded-md border border-line bg-surface-raised sm:block" />
          <p className="mt-2 hidden text-xs text-ink-muted sm:block">
            <Bone className="h-2.5 w-56" />
          </p>
        </div>
        {/* On wide screens these sit in the right rail. */}
        <div className="grid gap-4 sm:grid-cols-2 xl:hidden">
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-medium">Details</h2>
            <RailRows section={details} />
          </Card>
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-medium">
              <Bone className="w-36" />
            </h2>
            <RailRows section={more} />
          </Card>
        </div>
      </PageBody>
    </SitePageSkeleton>
  );
}

/** The file card phones get instead of the embedded PDF (ResourceViewer). */
function FileCardSkeleton() {
  return (
    <div className="rounded-md border border-line bg-surface-raised p-4 max-sm:m-4 sm:hidden">
      <div className="flex items-start gap-3">
        <span className="skeleton size-6 shrink-0" />
        <div className="min-w-0">
          <p className="flex h-[1lh] items-center text-[13px]">
            <Bone className="w-40" />
          </p>
          <p className="mt-0.5 flex h-[1lh] items-center text-xs">
            <Bone className="h-2.5 w-12" />
          </p>
        </div>
      </div>
      <span className="mt-3 flex h-7 w-full items-center justify-center gap-1.5 rounded-md border border-line-strong text-xs font-medium text-ink-muted site:rounded-none">
        <span className="size-4" />
        Open PDF
      </span>
    </div>
  );
}
